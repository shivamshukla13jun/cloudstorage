


import { Router,Request,Response,NextFunction } from "express";
import authRoutes from "microservices/auth-service/route";
import userRoutes from "microservices/user-service/route";
import fileStorageRoutes from "microservices/file-service/route";
import { microservicesConfig } from "microservices/microservices";
import { fileStorageService } from "microservices/file-service/fileStorage.service";
import { minioClient } from "libs/minio";
import { defaultBuckets } from "config/minio";

const rootRouter = Router();

rootRouter.use(microservicesConfig.auth.baseUrl, authRoutes);
rootRouter.use(microservicesConfig.user.baseUrl, userRoutes);
rootRouter.use(microservicesConfig.fileStorage.baseUrl, fileStorageRoutes);
// Public file serving route for custom URLs
rootRouter.get('/files/:userId/:folder?/:fileName', async (req: Request, res: Response) => {
  try {
    const { userId, folder, fileName } = req.params;
    
    // Build object name
    const objectName = folder ? `${userId}/${folder}/${fileName}` : `${userId}/${fileName}`;
    
    try {
      // Get file info first
      const fileInfo = await fileStorageService.getFileInfo(objectName);
      
      // Set appropriate headers
      res.set({
        'Content-Type': fileInfo.mimeType,
        'Content-Disposition': `inline; filename="${fileInfo.originalName}"`,
        'Content-Length': fileInfo.size.toString(),
        'Cache-Control': 'public, max-age=31536000', // Cache for 1 year
        'Access-Control-Allow-Origin': '*'
      });
      
      // Stream file directly from MinIO to response
      const fileStream = await minioClient.getFileStream(defaultBuckets.USER_FILES, objectName);
      fileStream.pipe(res);
      
      fileStream.on('error', (error) => {
        console.error('Stream error:', error);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Stream error' });
        }
      });
      
    } catch (error) {
      console.error('File not found:', error);
      if (!res.headersSent) {
        res.status(404).json({ error: 'File not found' });
      }
    }
  } catch (error) {
    console.error('Error serving file:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});
export default rootRouter;
