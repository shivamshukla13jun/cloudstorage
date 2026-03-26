import * as dotenv from 'dotenv';

dotenv.config();

export const minioConfig = {
  endpoint: process.env.MINIO_ENDPOINT || 'localhost',
  port: parseInt(process.env.MINIO_PORT || '9000'),
  accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
  secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin123',
  useSSL: process.env.MINIO_USE_SSL === 'true',
  region: process.env.MINIO_REGION || 'us-east-1'
};

export const defaultBuckets = {
  USER_FILES: 'user-files',
  TEMP_UPLOADS: 'temp-uploads',
  BACKUP: 'backup'
};

export const storageLimits = {
  FREE: 100 * 1024 * 1024, // 100MB
  BASIC: 1024 * 1024 * 1024, // 1GB
  PRO: 10 * 1024 * 1024 * 1024, // 10GB
  ENTERPRISE: 100 * 1024 * 1024 * 1024 // 100GB
};
