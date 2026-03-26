import { Request, Response, NextFunction } from 'express';
import { fileStorageService } from './fileStorage.service';
import { Role } from '../auth-service/types';

/**
 * @description Upload file to permanent storage
 * @type POST 
 * @path /api/files/upload
 */
export const uploadFile = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'No file uploaded' });
        return;
      }

      const { folder } = req.body;
      const user = req.user;
      const userId = user.id;
      const userSubscription = user.subscription;
      const userRole = user.role;

      const result = await fileStorageService.uploadFile(
        req.file.buffer,
        {
          userId,
          fileName: req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size,
          folder: folder ? `${userId}/${folder}` : userId
        },
        userSubscription,
        userRole
      );

      res.status(201).json({
        success: true,
        data: result
      });
      return;
    } catch (error) {
      console.error('Upload error:', error);
      next(error);
    }
  };

/**
 * @description Download file
 * @type GET 
 * @path /api/files/download/:objectName
 */
export const downloadFile = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { objectName } = req.params;
      const user = req.user;
      const userId = user.id;
      const userRole = user.role;

      // Verify user owns the file or is superadmin
      if (userRole !== Role.SUPERADMIN && !objectName.startsWith(userId)) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      const fileBuffer = await fileStorageService.downloadFile(objectName);
      const fileInfo = await fileStorageService.getFileInfo(objectName);

      res.set({
        'Content-Type': fileInfo.mimeType,
        'Content-Disposition': `attachment; filename="${fileInfo.originalName}"`,
        'Content-Length': fileBuffer.length.toString()
      });

      res.send(fileBuffer);
      return;
    } catch (error) {
      console.error('Download error:', error);
      next(error);
    }
  };

/**
 * @description Get file URL (presigned URL)
 * @type GET 
 * @path /api/files/url/:objectName
 */
export const getFileUrl = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { objectName } = req.params;
      const { expiry = '3600' } = req.query;
      const user = req.user;
      const userId = user.id;
      const userRole = user.role;

      // Verify user owns the file or is superadmin
      if (userRole !== Role.SUPERADMIN && !objectName.startsWith(userId)) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      const url = await fileStorageService.getFileUrl(objectName, parseInt(expiry as string));

      res.json({
        success: true,
        data: { url, expiry: parseInt(expiry as string) }
      });
    } catch (error) {
      console.error('Get URL error:', error);
      next(error);
    }
  };

/**
 * @description List user files
 * @type GET 
 * @path /api/files/files
 */
export const listFiles = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { folder } = req.query;
      const userId = req.user.id;

      const files = await fileStorageService.listUserFiles(
        userId,
        folder as string
      );

      // Generate URLs for each file
      const filesWithUrls = await Promise.all(
        files.map(async (file) => ({
          ...file,
          url: await fileStorageService.getFileUrl(file.objectName)
        }))
      );

      res.json({
        success: true,
        data: filesWithUrls
      });
    } catch (error) {
      console.error('List files error:', error);
      next(error);
    }
  };

/**
 * @description Get file information
 * @type GET 
 * @path /api/files/info/:objectName
 */
export const getFileInfo = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { objectName } = req.params;
      const user = req.user;
      const userId = user.id;
      const userRole = user.role;

      // Verify user owns the file or is superadmin
      if (userRole !== Role.SUPERADMIN && !objectName.startsWith(userId)) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      const fileInfo = await fileStorageService.getFileInfo(objectName);

      res.json({
        success: true,
        data: fileInfo
      });
    } catch (error) {
      console.error('Get file info error:', error);
      next(error);
    }
  };

/**
 * @description Delete file
 * @type DELETE 
 * @path /api/files/:objectName
 */
export const deleteFile = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { objectName } = req.params;
      const user = req.user;
      const userId = user.id;
      const userRole = user.role;

      // Verify user owns the file or is superadmin
      if (userRole !== Role.SUPERADMIN && !objectName.startsWith(userId)) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      await fileStorageService.deleteFile(objectName, userId);

      res.json({
        success: true,
        message: 'File deleted successfully'
      });
      return;
    } catch (error) {
      console.error('Delete error:', error);
      next(error);
    }
  };

/**
 * @description Move file to different folder
 * @type PUT 
 * @path /api/files/move/:objectName
 */
export const moveFile = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { objectName } = req.params;
      const { newFolder } = req.body;
      const user = req.user;
      const userId = user.id;
      const userRole = user.role;

      if (!newFolder) {
        res.status(400).json({ error: 'New folder is required' });
        return;
      }

      // Verify user owns the file or is superadmin
      if (userRole !== Role.SUPERADMIN && !objectName.startsWith(userId)) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      const result = await fileStorageService.moveFile(objectName, newFolder, userId);

      res.json({
        success: true,
        data: result
      });
      return;
    } catch (error) {
      console.error('Move error:', error);
      next(error);
    }
  };

/**
 * @description Create folder
 * @type POST 
 * @path /api/files/folder
 */
export const createFolder = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { folderName } = req.body;
      const userId = req.user.id;

      if (!folderName) {
        res.status(400).json({ error: 'Folder name is required' });
        return;
      }

      await fileStorageService.createFolder(userId, folderName);

      res.status(201).json({
        success: true,
        message: 'Folder created successfully'
      });
      return;
    } catch (error) {
      console.error('Create folder error:', error);
      next(error);
    }
  };

/**
 * @description Get user storage information
 * @type GET 
 * @path /api/files/storage/info
 */
export const getStorageInfo = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = req.user;
      const userId = user.id;
      const userSubscription = user.subscription || 'FREE';
      const userRole = user.role || 'user';

      const storageInfo = await fileStorageService.getUserStorageInfo(userId, userSubscription, userRole);

      res.json({
        success: true,
        data: storageInfo
      });
    } catch (error) {
      console.error('Storage info error:', error);
      next(error);
    }
  };

// Temporary file upload functions for profile updates

/**
 * @description Upload file to temporary storage
 * @type POST 
 * @path /api/files/temp/upload
 */
export const uploadTempFile = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'No file uploaded' });
        return;
      }

      const result = await fileStorageService.uploadTempFile(
        req.file.buffer,
        {
          fileName: req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size,
        }
      );

      res.status(201).json({
        success: true,
        data: result,
        message: 'File uploaded to temporary storage successfully'
      });
      return;
    } catch (error) {
      console.error('Temp upload error:', error);
      next(error);
    }
  };

/**
 * @description Get temporary file info
 * @type GET 
 * @path /api/files/temp/:tempId
 */
export const getTempFileInfo = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { tempId } = req.params;
      const fileInfo = await fileStorageService.getTempFileInfo(tempId);

      if (!fileInfo) {
        res.status(404).json({ error: 'Temporary file not found or expired' });
        return;
      }

      res.json({
        success: true,
        data: fileInfo
      });
    } catch (error) {
      console.error('Get temp file info error:', error);
      next(error);
    }
  };

/**
 * @description Get temporary file URL
 * @type GET 
 * @path /api/files/temp/:tempId/url
 */
export const getTempFileUrl = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { tempId } = req.params;
      const { expiry = '3600' } = req.query;

      const url = await fileStorageService.getTempFileUrl(tempId, parseInt(expiry as string));

      if (!url) {
        res.status(404).json({ error: 'Temporary file not found or expired' });
        return;
      }

      res.json({
        success: true,
        data: { url, expiry: parseInt(expiry as string) }
      });
    } catch (error) {
      console.error('Get temp file URL error:', error);
      next(error);
    }
  };

/**
 * @description Move temporary file to permanent storage
 * @type POST 
 * @path /api/files/temp/:tempId/move
 */
export const moveToPermanentStorage = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { tempId } = req.params;
      const { folder } = req.body;
      const user = req.user;
      const userId = user.id;

      const result = await fileStorageService.moveToPermanentStorage(tempId, userId, folder);

      res.json({
        success: true,
        data: result,
        message: 'File moved to permanent storage successfully'
      });
    } catch (error) {
      console.error('Move file error:', error);
      next(error);
    }
  };

/**
 * @description Delete temporary file
 * @type DELETE 
 * @path /api/files/temp/:tempId
 */
export const deleteTempFile = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { tempId } = req.params;
      const success = await fileStorageService.deleteTempFile(tempId);

      if (!success) {
        res.status(404).json({ error: 'Temporary file not found' });
        return;
      }

      res.json({
        success: true,
        message: 'Temporary file deleted successfully'
      });
      return;
    } catch (error) {
      console.error('Delete temp file error:', error);
      next(error);
    }
  };

/**
 * @description Clean up expired temporary files
 * @type POST 
 * @path /api/files/temp/cleanup
 */
export const cleanupExpiredTempFiles = 
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = req.user;
      const userRole = user.role;

      // Only allow admins to run cleanup
      if (userRole !== Role.ADMIN && userRole !== Role.SUPERADMIN) {
        res.status(403).json({ error: 'Admin access required' });
        return;
      }

      const deletedCount = await fileStorageService.cleanupExpiredTempFiles();

      res.json({
        success: true,
        data: { deletedCount },
        message: `Cleaned up ${deletedCount} expired temporary files`
      });
      return;
    } catch (error) {
      console.error('Cleanup error:', error);
      next(error);
    }
  };