import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

// Zod schemas for validation
const FileUploadSchema = z.object({
  folder: z.string().optional().describe('Optional folder path within user directory'),
});

const FileMoveSchema = z.object({
  newFolder: z.string().min(1).describe('Destination folder path'),
});

const FolderCreateSchema = z.object({
  folderName: z.string().min(1).max(255).describe('Name of the folder to create'),
});

const FileInfoResponseSchema = z.object({
  id: z.string().describe('Unique file identifier'),
  fileName: z.string().describe('Generated file name'),
  originalName: z.string().describe('Original uploaded file name'),
  mimeType: z.string().describe('File MIME type'),
  size: z.number().describe('File size in bytes'),
  url: z.string().optional().describe('File access URL (when applicable)'),
  bucket: z.string().describe('MinIO bucket name'),
  objectName: z.string().describe('MinIO object name'),
  uploadedAt: z.string().datetime().describe('Upload timestamp'),
  metadata: z.record(z.string(), z.string()).optional().describe('File metadata'),
});

const StorageInfoResponseSchema = z.object({
  userId: z.string().describe('User ID'),
  usedSpace: z.number().describe('Used storage space in bytes'),
  totalSpace: z.number().describe('Total allocated storage space in bytes'),
  availableSpace: z.number().describe('Available storage space in bytes'),
  fileCount: z.number().describe('Total number of files'),
});

const ErrorResponseSchema = z.object({
  success: z.literal(false),
  error: z.string().describe('Error message'),
});

const SuccessResponseSchema = z.object({
  success: z.literal(true),
  data: z.any().describe('Response data'),
});

// Swagger definitions
export const fileStorageSwaggerDefinitions = {
  components: {
    schemas: {
      FileUploadRequest: zodToJsonSchema(FileUploadSchema as any),
      FileMoveRequest: zodToJsonSchema(FileMoveSchema as any),
      FolderCreateRequest: zodToJsonSchema(FolderCreateSchema as any),
      FileInfoResponse: zodToJsonSchema(FileInfoResponseSchema as any),
      StorageInfoResponse: zodToJsonSchema(StorageInfoResponseSchema as any),
      ErrorResponse: zodToJsonSchema(ErrorResponseSchema as any),
      SuccessResponse: zodToJsonSchema(SuccessResponseSchema as any),
    },
    securitySchemes: {
      bearerAuth: {
        type: 'http' as const,
        scheme: 'bearer' as const,
        bearerFormat: 'JWT',
        description: 'JWT authentication token',
      },
    },
  },
  security: [
    {
      bearerAuth: [],
    },
  ],
  tags: [{ name: 'File Storage', description: 'File storage operations' }],
};

// Swagger paths
export const fileStorageSwaggerPaths = {
  '/api/files/upload': {
    post: {
      tags: ['File Storage'],
      summary: 'Upload a file',
      description: 'Upload a file to user storage. Superadmins have unlimited storage, regular users are limited by subscription.',
      security: [{ bearerAuth: [] }],
      consumes: ['multipart/form-data'],
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: {
                file: { type: 'string', format: 'binary' },
                folder: { type: 'string' },
              },
              required: ['file'],
            },
          },
        },
      },
      responses: {
        201: {
          description: 'File uploaded successfully',
          schema: {
            allOf: [
              { $ref: '#/components/schemas/SuccessResponse' },
              {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/FileInfoResponse' },
                },
              },
            ],
          },
        },
        400: {
          description: 'Bad request - No file uploaded or invalid file type',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        401: {
          description: 'Unauthorized - Invalid or missing token',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        413: {
          description: 'Payload too large - File exceeds size limit',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        500: {
          description: 'Internal server error',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
      },
    },
  },

  '/api/files/download/{objectName}': {
    get: {
      tags: ['File Storage'],
      summary: 'Download a file',
      description: 'Download a file by object name. Users can only download their own files, superadmins can download any file.',
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'objectName',
          in: 'path',
          required: true,
          type: 'string',
          description: 'MinIO object name (file path)',
        },
      ],
      responses: {
        200: {
          description: 'File downloaded successfully',
          schema: {
            type: 'file',
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing token',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        403: {
          description: 'Forbidden - Access denied to file',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        404: {
          description: 'File not found',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        500: {
          description: 'Internal server error',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
      },
    },
  },

  '/api/files/url/{objectName}': {
    get: {
      tags: ['File Storage'],
      summary: 'Get presigned file URL',
      description: 'Generate a presigned URL for file access. Users can only access their own files, superadmins can access any file.',
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'objectName',
          in: 'path',
          required: true,
          type: 'string',
          description: 'MinIO object name (file path)',
        },
        {
          name: 'expiry',
          in: 'query',
          required: false,
          type: 'integer',
          default: 3600,
          description: 'URL expiry time in seconds (default: 3600 = 1 hour)',
        },
      ],
      responses: {
        200: {
          description: 'Presigned URL generated successfully',
          schema: {
            allOf: [
              { $ref: '#/components/schemas/SuccessResponse' },
              {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      url: { type: 'string', description: 'Presigned URL' },
                      expiry: { type: 'integer', description: 'URL expiry time in seconds' },
                    },
                  },
                },
              },
            ],
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing token',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        403: {
          description: 'Forbidden - Access denied to file',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        404: {
          description: 'File not found',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        500: {
          description: 'Internal server error',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
      },
    },
  },

  '/api/files/files': {
    get: {
      tags: ['File Storage'],
      summary: 'List user files',
      description: 'Get a list of all files for the authenticated user. Superadmins can see all files.',
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'folder',
          in: 'query',
          required: false,
          type: 'string',
          description: 'Optional folder path to filter files',
        },
      ],
      responses: {
        200: {
          description: 'Files retrieved successfully',
          schema: {
            allOf: [
              { $ref: '#/components/schemas/SuccessResponse' },
              {
                type: 'object',
                properties: {
                  data: {
                    type: 'array',
                    items: { $ref: '#/components/schemas/FileInfoResponse' },
                  },
                },
              },
            ],
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing token',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        500: {
          description: 'Internal server error',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
      },
    },
  },

  '/api/files/info/{objectName}': {
    get: {
      tags: ['File Storage'],
      summary: 'Get file information',
      description: 'Get detailed information about a specific file. Users can only access their own files, superadmins can access any file.',
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'objectName',
          in: 'path',
          required: true,
          type: 'string',
          description: 'MinIO object name (file path)',
        },
      ],
      responses: {
        200: {
          description: 'File information retrieved successfully',
          schema: {
            allOf: [
              { $ref: '#/components/schemas/SuccessResponse' },
              {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/FileInfoResponse' },
                },
              },
            ],
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing token',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        403: {
          description: 'Forbidden - Access denied to file',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        404: {
          description: 'File not found',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        500: {
          description: 'Internal server error',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
      },
    },
  },

  '/api/files/{objectName}': {
    delete: {
      tags: ['File Storage'],
      summary: 'Delete a file',
      description: 'Delete a file by object name. Users can only delete their own files, superadmins can delete any file.',
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'objectName',
          in: 'path',
          required: true,
          type: 'string',
          description: 'MinIO object name (file path)',
        },
      ],
      responses: {
        200: {
          description: 'File deleted successfully',
          schema: {
            allOf: [
              { $ref: '#/components/schemas/SuccessResponse' },
              {
                type: 'object',
                properties: {
                  message: { type: 'string', example: 'File deleted successfully' },
                },
              },
            ],
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing token',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        403: {
          description: 'Forbidden - Access denied to file',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        404: {
          description: 'File not found',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        500: {
          description: 'Internal server error',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
      },
    },
  },

  '/api/files/move/{objectName}': {
    put: {
      tags: ['File Storage'],
      summary: 'Move a file',
      description: 'Move a file to a different folder. Users can only move their own files, superadmins can move any file.',
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'objectName',
          in: 'path',
          required: true,
          type: 'string',
          description: 'MinIO object name (file path)',
        },
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/FileMoveRequest' },
          },
        },
      },
      responses: {
        200: {
          description: 'File moved successfully',
          schema: {
            allOf: [
              { $ref: '#/components/schemas/SuccessResponse' },
              {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/FileInfoResponse' },
                },
              },
            ],
          },
        },
        400: {
          description: 'Bad request - New folder is required',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        401: {
          description: 'Unauthorized - Invalid or missing token',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        403: {
          description: 'Forbidden - Access denied to file',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        404: {
          description: 'File not found',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        500: {
          description: 'Internal server error',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
      },
    },
  },

  '/api/files/folder': {
    post: {
      tags: ['File Storage'],
      summary: 'Create a folder',
      description: 'Create a new folder in the user directory. Superadmins can create folders anywhere.',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/FolderCreateRequest' },
          },
        },
      },
      responses: {
        201: {
          description: 'Folder created successfully',
          schema: {
            allOf: [
              { $ref: '#/components/schemas/SuccessResponse' },
              {
                type: 'object',
                properties: {
                  message: { type: 'string', example: 'Folder created successfully' },
                },
              },
            ],
          },
        },
        400: {
          description: 'Bad request - Folder name is required',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        401: {
          description: 'Unauthorized - Invalid or missing token',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        500: {
          description: 'Internal server error',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
      },
    },
  },

  '/api/files/storage/info': {
    get: {
      tags: ['File Storage'],
      summary: 'Get storage information',
      description: 'Get storage usage information for the authenticated user. Superadmins see unlimited storage.',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Storage information retrieved successfully',
          schema: {
            allOf: [
              { $ref: '#/components/schemas/SuccessResponse' },
              {
                type: 'object',
                properties: {
                  data: { $ref: '#/components/schemas/StorageInfoResponse' },
                },
              },
            ],
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing token',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        500: {
          description: 'Internal server error',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
      },
    },
  },
};
