import { Router } from 'express';
import multer from 'multer';
import { fileStorageService } from './fileStorage.service';
import { minioClient } from '../../libs/minio';
import { defaultBuckets } from '../../config/minio';
import { Middleware } from '../../middlewares';
import { Request, Response } from 'express';
import { Role } from '../auth-service/types';
import {
  uploadFile,
  downloadFile,
  getFileUrl,
  listFiles,
  getFileInfo,
  deleteFile,
  moveFile,
  createFolder,
  getStorageInfo,
  uploadTempFile,
  getTempFileInfo,
  getTempFileUrl,
  moveToPermanentStorage,
  deleteTempFile,
  cleanupExpiredTempFiles
} from './file.controller';

const router = Router();

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: parseInt(process.env.UPLOAD_MAX_SIZE || '10485760') // 10MB default
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = process.env.ALLOWED_FILE_TYPES?.split(',') || [
      'image/jpeg', 'image/png', 'image/gif', 'image/webp'
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type'));
    }
  }
});

// Permanent file storage routes
router.post('/upload', Middleware.verifyToken, upload.single('file'), uploadFile);
router.get('/download/:objectName', Middleware.verifyToken, downloadFile);
router.get('/url/:objectName', Middleware.verifyToken, getFileUrl);
router.get('/files', Middleware.verifyToken, listFiles);
router.get('/info/:objectName', Middleware.verifyToken, getFileInfo);
router.delete('/:objectName', Middleware.verifyToken, deleteFile);
router.put('/move/:objectName', Middleware.verifyToken, moveFile);
router.post('/folder', Middleware.verifyToken, createFolder);
router.get('/storage/info', Middleware.verifyToken, getStorageInfo);

// Temporary file storage routes for profile updates
router.post('/temp/upload', Middleware.verifyToken, upload.single('file'), uploadTempFile);
router.get('/temp/:tempId', Middleware.verifyToken, getTempFileInfo);
router.get('/temp/:tempId/url', Middleware.verifyToken, getTempFileUrl);
router.post('/temp/:tempId/move', Middleware.verifyToken, moveToPermanentStorage);
router.delete('/temp/:tempId', Middleware.verifyToken, deleteTempFile);
router.post('/temp/cleanup', Middleware.verifyToken, cleanupExpiredTempFiles);



// Temporary file serving route for custom URLs
router.get('/temp/:fileName', async (req: Request, res: Response) => {
  try {
    const { fileName } = req.params;
    const objectName = `temp/${fileName}`;
    
    try {
      // Get temp file info
      const tempFileInfo = await fileStorageService.getTempFileInfoByFileName(fileName);
      
      if (!tempFileInfo) {
        return res.status(404).json({ error: 'Temporary file not found or expired' });
      }
      
      // Check if file has expired
      if (tempFileInfo.expiresAt < new Date()) {
        return res.status(404).json({ error: 'Temporary file has expired' });
      }
      
      // Set appropriate headers
      res.set({
        'Content-Type': tempFileInfo.mimeType,
        'Content-Disposition': `inline; filename="${tempFileInfo.originalName}"`,
        'Content-Length': tempFileInfo.size.toString(),
        'Cache-Control': 'public, max-age=3600', // Cache for 1 hour
        'Access-Control-Allow-Origin': '*'
      });
      
      // Stream file directly from MinIO to response
      const fileStream = await minioClient.getFileStream('temp-uploads', objectName);
      fileStream.pipe(res);
      
      fileStream.on('error', (error) => {
        console.error('Stream error:', error);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Stream error' });
        }
      });
      
    } catch (error) {
      console.error('Temp file not found:', error);
      if (!res.headersSent) {
        res.status(404).json({ error: 'Temporary file not found' });
      }
    }
  } catch (error) {
    console.error('Error serving temp file:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
