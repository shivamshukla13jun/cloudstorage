import { minioClient } from '../../libs/minio';
import { defaultBuckets, storageLimits } from '../../config/minio';
import { v4 as uuidv4 } from 'uuid';

export interface FileUploadOptions {
  userId: string;
  fileName: string;
  mimeType: string;
  size: number;
  folder?: string;
  metadata?: Record<string, string>;
}

export interface FileResponse {
  id: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  customUrl: string;
  bucket: string;
  objectName: string;
  uploadedAt: Date;
  metadata?: Record<string, string>;
}

export interface UserStorageInfo {
  userId: string;
  usedSpace: number;
  totalSpace: number;
  availableSpace: number;
  fileCount: number;
}

export interface TempFileResponse {
  tempId: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  size: number;
  bucket: string;
  objectName: string;
  uploadedAt: Date;
  expiresAt: Date;
}

export class FileStorageService {
  private readonly CUSTOM_HOST = process.env.CUSTOM_FILE_HOST || 'https://files.yourdomain.com';
  private readonly TEMP_FILE_EXPIRY_HOURS = 24;

  /**
   * Generate short filename from original name
   */
  private generateShortFileName(originalName: string): string {
    const extension = originalName.split('.').pop() || '';
    const timestamp = Date.now().toString(36); // Base36 timestamp
    const random = Math.random().toString(36).substring(2, 8); // 6 char random string
    return `${timestamp}${random}.${extension}`;
  }

  /**
   * Generate custom URL for file access
   */
  private generateCustomUrl(objectName: string, isTemp: boolean = false): string {
    const path = isTemp ? `temp/${objectName}` : `files/${objectName}`;
    return `${this.CUSTOM_HOST}/${path}`;
  }
  async uploadFile(
    fileBuffer: Buffer,
    options: FileUploadOptions,
    userSubscription: 'FREE' | 'BASIC' | 'PRO' | 'ENTERPRISE' = 'FREE',
    userRole: string = 'user'
  ): Promise<FileResponse> {
    const { userId, fileName, mimeType, size, folder = '', metadata = {} } = options;
    
    // Check storage limits (skip for superadmin)
    if (userRole !== 'superadmin') {
      await this.checkStorageLimit(userId, size, userSubscription);
    }
    
    // Generate short filename instead of UUID
    const shortFileName = this.generateShortFileName(fileName);
    const objectName = folder ? `${folder}/${shortFileName}` : shortFileName;
    
    // Prepare metadata
    const fileMetadata = {
      ...metadata,
      'user-id': userId,
      'original-name': fileName,
      'short-name': shortFileName,
      'content-type': mimeType,
      'file-size': size.toString(),
      'upload-date': new Date().toISOString()
    };
    
    // Upload to MinIO
    await minioClient.uploadFile(defaultBuckets.USER_FILES, objectName, fileBuffer, fileMetadata);
    
    // Generate custom URL
    const customUrl = this.generateCustomUrl(objectName);
    
    return {
      id: shortFileName,
      fileName: shortFileName,
      originalName: fileName,
      mimeType,
      size,
      url: await minioClient.getFileUrl(defaultBuckets.USER_FILES, objectName),
      customUrl,
      bucket: defaultBuckets.USER_FILES,
      objectName,
      uploadedAt: new Date(),
      metadata: fileMetadata
    };
  }

  async downloadFile(objectName: string): Promise<Buffer> {
    return await minioClient.downloadFile(defaultBuckets.USER_FILES, objectName);
  }

  async deleteFile(objectName: string, userId: string): Promise<void> {
    // Verify file belongs to user
    const fileInfo = await minioClient.getFileInfo(defaultBuckets.USER_FILES, objectName);
    // Note: In a real implementation, you'd check metadata to verify ownership
    
    await minioClient.deleteFile(defaultBuckets.USER_FILES, objectName);
  }

  async listUserFiles(userId: string, folder?: string): Promise<FileResponse[]> {
    const prefix = folder ? `${userId}/${folder}` : `${userId}/`;
    const files = await minioClient.listFiles(defaultBuckets.USER_FILES, prefix);
    
    return files.map(file => {
      const objectName = file.name || '';
      return {
        id: file.name?.split('/').pop() || '',
        fileName: file.name?.split('/').pop() || '',
        originalName: (file as any).metadata?.['original-name'] || file.name?.split('/').pop() || '',
        mimeType: (file as any).metadata?.['content-type'] || 'application/octet-stream',
        size: file.size || 0,
        url: '', // Will be generated on demand
        customUrl: this.generateCustomUrl(objectName),
        bucket: defaultBuckets.USER_FILES,
        objectName,
        uploadedAt: file.lastModified || new Date(),
        metadata: (file as any).metadata as Record<string, string>
      };
    });
  }

  async getFileUrl(objectName: string, expiry: number = 3600): Promise<string> {
    return await minioClient.getFileUrl(defaultBuckets.USER_FILES, objectName, expiry);
  }

  async getFileInfo(objectName: string): Promise<FileResponse> {
    const fileInfo = await minioClient.getFileInfo(defaultBuckets.USER_FILES, objectName);
    
    return {
      id: fileInfo.name?.split('/').pop() || '',
      fileName: fileInfo.name?.split('/').pop() || '',
      originalName: fileInfo.metadata?.['original-name'] || fileInfo.name || '',
      mimeType: fileInfo.metadata?.['content-type'] || 'application/octet-stream',
      size: fileInfo.size || 0,
      url: await minioClient.getFileUrl(defaultBuckets.USER_FILES, objectName),
      customUrl: this.generateCustomUrl(objectName),
      bucket: defaultBuckets.USER_FILES,
      objectName,
      uploadedAt: fileInfo.lastModified || new Date(),
      metadata: fileInfo.metadata as Record<string, string>
    };
  }

  async getUserStorageInfo(userId: string, subscription: 'FREE' | 'BASIC' | 'PRO' | 'ENTERPRISE' = 'FREE', userRole: string = 'user'): Promise<UserStorageInfo> {
    const prefix = `${userId}/`;
    const files = await minioClient.listFiles(defaultBuckets.USER_FILES, prefix);
    
    const usedSpace = files.reduce((total, file) => total + (file.size || 0), 0);
    
    // Superadmin gets unlimited storage
    const totalSpace = userRole === 'superadmin' ? Number.MAX_SAFE_INTEGER : storageLimits[subscription];
    const availableSpace = totalSpace - usedSpace;
    
    return {
      userId,
      usedSpace,
      totalSpace,
      availableSpace,
      fileCount: files.length
    };
  }

  private async checkStorageLimit(
    userId: string,
    fileSize: number,
    subscription: 'FREE' | 'BASIC' | 'PRO' | 'ENTERPRISE'
  ): Promise<void> {
    const storageInfo = await this.getUserStorageInfo(userId, subscription);
    
    if (storageInfo.availableSpace < fileSize) {
      throw new Error(`Storage limit exceeded. Available: ${storageInfo.availableSpace} bytes, Required: ${fileSize} bytes`);
    }
  }

  async moveFile(
    objectName: string,
    newFolder: string,
    userId: string
  ): Promise<FileResponse> {
    const newObjectName = `${userId}/${newFolder}/${objectName.split('/').pop()}`;
    
    await minioClient.copyFile(
      defaultBuckets.USER_FILES,
      objectName,
      defaultBuckets.USER_FILES,
      newObjectName
    );
    
    await minioClient.deleteFile(defaultBuckets.USER_FILES, objectName);
    
    return this.getFileInfo(newObjectName);
  }

  async createFolder(userId: string, folderName: string): Promise<void> {
    // MinIO doesn't have explicit folders, but we can create an empty object with a trailing slash
    const folderObject = `${userId}/${folderName}/.folder`;
    await minioClient.uploadFile(
      defaultBuckets.USER_FILES,
      folderObject,
      Buffer.from(''),
      { 'user-id': userId, 'is-folder': 'true' }
    );
  }

  // Temporary file storage methods for profile updates

  async uploadTempFile(
    fileBuffer: Buffer,
    options: {
      fileName: string;
      mimeType: string;
      size: number;
    }
  ): Promise<TempFileResponse> {
    const { fileName, mimeType, size } = options;
    
    const tempId = uuidv4();
    const shortFileName = this.generateShortFileName(fileName);
    const objectName = `temp/${shortFileName}`;
    
    const uploadedAt = new Date();
    const expiresAt = new Date(uploadedAt.getTime() + this.TEMP_FILE_EXPIRY_HOURS * 60 * 60 * 1000);
    
    const fileMetadata = {
      'temp-id': tempId,
      'original-name': fileName,
      'short-name': shortFileName,
      'content-type': mimeType,
      'uploaded-at': uploadedAt.toISOString(),
      'expires-at': expiresAt.toISOString(),
      'file-size': size.toString(),
    };
    
    await minioClient.uploadFile(
      'temp-uploads',
      objectName,
      fileBuffer,
      fileMetadata
    );
    
    return {
      tempId,
      fileName: shortFileName,
      originalName: fileName,
      mimeType,
      size,
      bucket: 'temp-uploads',
      objectName,
      uploadedAt,
      expiresAt
    };
  }

  async getTempFileInfo(tempId: string): Promise<TempFileResponse | null> {
    try {
      const files = await minioClient.listFiles('temp-uploads', `temp/${tempId}`);
      
      if (files.length === 0) {
        return null;
      }
      
      const file = files[0];
      const fileInfo = await minioClient.getFileInfo('temp-uploads', file.name || '');
      
      const expiresAt = new Date(fileInfo.metadata?.['expires-at'] || '');
      if (expiresAt < new Date()) {
        await minioClient.deleteFile('temp-uploads', file.name || '');
        return null;
      }
      
      return {
        tempId,
        fileName: file.name?.split('/').pop() || '',
        originalName: fileInfo.metadata?.['original-name'] || '',
        mimeType: fileInfo.metadata?.['content-type'] || 'application/octet-stream',
        size: parseInt(fileInfo.metadata?.['file-size'] || '0'),
        bucket: 'temp-uploads',
        objectName: file.name || '',
        uploadedAt: new Date(fileInfo.metadata?.['uploaded-at'] || ''),
        expiresAt
      };
    } catch (error) {
      console.error('Error getting temp file info:', error);
      return null;
    }
  }

  async getTempFileInfoByFileName(fileName: string): Promise<TempFileResponse | null> {
    try {
      const objectName = `temp/${fileName}`;
      const fileInfo = await minioClient.getFileInfo('temp-uploads', objectName);
      
      const expiresAt = new Date(fileInfo.metadata?.['expires-at'] || '');
      if (expiresAt < new Date()) {
        await minioClient.deleteFile('temp-uploads', objectName);
        return null;
      }
      
      return {
        tempId: fileInfo.metadata?.['temp-id'] || '',
        fileName: fileName,
        originalName: fileInfo.metadata?.['original-name'] || '',
        mimeType: fileInfo.metadata?.['content-type'] || 'application/octet-stream',
        size: parseInt(fileInfo.metadata?.['file-size'] || '0'),
        bucket: 'temp-uploads',
        objectName,
        uploadedAt: new Date(fileInfo.metadata?.['uploaded-at'] || ''),
        expiresAt
      };
    } catch (error) {
      console.error('Error getting temp file info by filename:', error);
      return null;
    }
  }

  async moveToPermanentStorage(
    tempId: string,
    userId: string,
    folder?: string
  ): Promise<FileResponse | null> {
    try {
      const tempFile = await this.getTempFileInfo(tempId);
      
      if (!tempFile) {
        throw new Error('Temporary file not found or expired');
      }
      
      const permanentFileName = this.generateShortFileName(tempFile.originalName);
      const permanentObjectName = folder ? `${userId}/${folder}/${permanentFileName}` : `${userId}/${permanentFileName}`;
      
      const fileBuffer = await minioClient.downloadFile('temp-uploads', tempFile.objectName);
      
      await minioClient.uploadFile(
        defaultBuckets.USER_FILES,
        permanentObjectName,
        fileBuffer,
        {
          'user-id': userId,
          'original-name': tempFile.originalName,
          'short-name': permanentFileName,
          'content-type': tempFile.mimeType,
          'temp-id': tempId,
          'moved-at': new Date().toISOString(),
        }
      );
      
      await minioClient.deleteFile('temp-uploads', tempFile.objectName);
      
      // Generate custom URL
      const customUrl = this.generateCustomUrl(permanentObjectName);
      
      return {
        id: permanentFileName,
        fileName: permanentFileName,
        originalName: tempFile.originalName,
        mimeType: tempFile.mimeType,
        size: tempFile.size,
        url: await minioClient.getFileUrl(defaultBuckets.USER_FILES, permanentObjectName),
        customUrl,
        bucket: defaultBuckets.USER_FILES,
        objectName: permanentObjectName,
        uploadedAt: new Date(),
        metadata: {
          'user-id': userId,
          'original-name': tempFile.originalName,
          'short-name': permanentFileName,
          'content-type': tempFile.mimeType,
          'temp-id': tempId,
          'moved-at': new Date().toISOString(),
        }
      };
    } catch (error) {
      console.error('Error moving file to permanent storage:', error);
      throw error;
    }
  }

// ...
  async deleteTempFile(tempId: string): Promise<boolean> {
    try {
      const tempFile = await this.getTempFileInfo(tempId);
      
      if (!tempFile) {
        return false;
      }
      
      await minioClient.deleteFile('temp-uploads', tempFile.objectName);
      return true;
    } catch (error) {
      console.error('Error deleting temp file:', error);
      return false;
    }
  }

  async getTempFileUrl(tempId: string, expiry: number = 3600): Promise<string | null> {
    try {
      const tempFile = await this.getTempFileInfo(tempId);
      
      if (!tempFile) {
        return null;
      }
      
      return await minioClient.getFileUrl('temp-uploads', tempFile.objectName, expiry);
    } catch (error) {
      console.error('Error getting temp file URL:', error);
      return null;
    }
  }

  async cleanupExpiredTempFiles(): Promise<number> {
    try {
      const files = await minioClient.listFiles('temp-uploads', 'temp/');
      let deletedCount = 0;
      
      for (const file of files) {
        try {
          const fileInfo = await minioClient.getFileInfo('temp-uploads', file.name || '');
          const expiresAt = new Date(fileInfo.metadata?.['expires-at'] || '');
          
          if (expiresAt < new Date()) {
            await minioClient.deleteFile('temp-uploads', file.name || '');
            deletedCount++;
          }
        } catch (error) {
          try {
            await minioClient.deleteFile('temp-uploads', file.name || '');
            deletedCount++;
          } catch (deleteError) {
            console.error('Error deleting expired file:', deleteError);
          }
        }
      }
      
      console.log(`Cleaned up ${deletedCount} expired temporary files`);
      return deletedCount;
    } catch (error) {
      console.error('Error during cleanup:', error);
      return 0;
    }
  }
}

export const fileStorageService = new FileStorageService();
