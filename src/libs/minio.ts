import * as Minio from 'minio';
import { minioConfig, defaultBuckets } from '../config/minio';

class MinioClient {
  private client: Minio.Client;
  private static instance: MinioClient;

  private constructor() {
    this.client = new Minio.Client({
      endPoint: minioConfig.endpoint,
      port: minioConfig.port,
      useSSL: minioConfig.useSSL,
      accessKey: minioConfig.accessKey,
      secretKey: minioConfig.secretKey,
      region: minioConfig.region
    });
  }

  public static getInstance(): MinioClient {
    if (!MinioClient.instance) {
      MinioClient.instance = new MinioClient();
    }
    return MinioClient.instance;
  }

  public getClient(): Minio.Client {
    return this.client;
  }

  public async initializeBuckets(): Promise<void> {
    try {
      const buckets = Object.values(defaultBuckets);
      
      for (const bucketName of buckets) {
        const exists = await this.client.bucketExists(bucketName);
        if (!exists) {
          await this.client.makeBucket(bucketName, minioConfig.region);
          console.log(`Bucket created: ${bucketName}`);
        }
      }
    } catch (error) {
      console.error('Error initializing buckets:', error);
      throw error;
    }
  }

  public async uploadFile(
    bucketName: string,
    objectName: string,
    buffer: Buffer,
    metaData?: Record<string, string>
  ): Promise<string> {
    try {
      await this.client.putObject(bucketName, objectName, buffer, buffer.length, metaData);
      return objectName;
    } catch (error) {
      console.error('Error uploading file:', error);
      throw error;
    }
  }

  public async downloadFile(bucketName: string, objectName: string): Promise<Buffer> {
    try {
      const stream = await this.client.getObject(bucketName, objectName);
      const chunks: Buffer[] = [];
      
      return new Promise((resolve, reject) => {
        stream.on('data', (chunk) => {
          chunks.push(chunk);
        });
        
        stream.on('end', () => {
          resolve(Buffer.concat(chunks));
        });
        
        stream.on('error', (error) => {
          reject(error);
        });
      });
    } catch (error) {
      console.error('Error downloading file:', error);
      throw error;
    }
  }

  public async getFileStream(bucketName: string, objectName: string): Promise<NodeJS.ReadableStream> {
    try {
      return await this.client.getObject(bucketName, objectName);
    } catch (error) {
      console.error('Error getting file stream:', error);
      throw error;
    }
  }

  public async deleteFile(bucketName: string, objectName: string): Promise<void> {
    try {
      await this.client.removeObject(bucketName, objectName);
    } catch (error) {
      console.error('Error deleting file:', error);
      throw error;
    }
  }

  public async listFiles(bucketName: string, prefix?: string): Promise<Minio.BucketItem[]> {
    try {
      const stream = this.client.listObjects(bucketName, prefix, true);
      const files: Minio.BucketItem[] = [];
      
      return new Promise((resolve, reject) => {
        stream.on('data', (obj) => {
          // Convert ObjectInfo to BucketItem format
          const bucketItem: Minio.BucketItem = {
            name: obj.name || '',
            size: obj.size || 0,
            etag: obj.etag || '',
            lastModified: obj.lastModified || new Date()
          };
          files.push(bucketItem);
        });
        stream.on('end', () => resolve(files));
        stream.on('error', reject);
      });
    } catch (error) {
      console.error('Error listing files:', error);
      throw error;
    }
  }

  public async getFileUrl(bucketName: string, objectName: string, expiry: number = 3600): Promise<string> {
    try {
      return await this.client.presignedGetObject(bucketName, objectName, expiry);
    } catch (error) {
      console.error('Error getting file URL:', error);
      throw error;
    }
  }

  public async getFileInfo(bucketName: string, objectName: string): Promise<Minio.BucketItem & { metadata?: Record<string, string> }> {
    try {
      const stat = await this.client.statObject(bucketName, objectName);
      return {
        name: objectName,
        size: stat.size,
        lastModified: stat.lastModified,
        etag: stat.etag,
        metadata: stat.metaData
      };
    } catch (error) {
      console.error('Error getting file info:', error);
      throw error;
    }
  }

  public async copyFile(
    sourceBucket: string,
    sourceObject: string,
    destinationBucket: string,
    destinationObject: string
  ): Promise<void> {
    try {
      const conditions = new Minio.CopyConditions();
      await this.client.copyObject(
        destinationBucket,
        destinationObject,
        `/${sourceBucket}/${sourceObject}`,
        conditions
      );
    } catch (error) {
      console.error('Error copying file:', error);
      throw error;
    }
  }
}

export const minioClient = MinioClient.getInstance();
