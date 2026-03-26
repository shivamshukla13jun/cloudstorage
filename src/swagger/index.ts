import swaggerJsdoc from 'swagger-jsdoc';
import { fileStorageSwaggerDefinitions, fileStorageSwaggerPaths } from './fileStorage.swagger';
import { authSwaggerDefinitions, authSwaggerPaths } from './auth.swagger';

// Swagger configuration
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Cloud Storage API',
      version: '1.0.0',
      description: 'AWS S3-like cloud storage API with subscription-based storage limits and superadmin privileges',
      contact: {
        name: 'API Support',
        email: 'support@cloudstorage.com',
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT',
      },
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Development server',
      },
      {
        url: 'https://api.cloudstorage.com',
        description: 'Production server',
      },
    ],
    components: {
      ...fileStorageSwaggerDefinitions.components,
      ...authSwaggerDefinitions.components,
      securitySchemes: {
        ...fileStorageSwaggerDefinitions.components.securitySchemes,
        ...authSwaggerDefinitions.components.securitySchemes,
      },
      schemas: {
        ...fileStorageSwaggerDefinitions.components.schemas,
        ...authSwaggerDefinitions.components.schemas,
      },
    },
    security: [
      {
        bearerAuth: [],
      },
    ],
    tags: [
      ...fileStorageSwaggerDefinitions.tags,
      ...authSwaggerDefinitions.tags,
    ],
    paths: {
      ...fileStorageSwaggerPaths,
      ...authSwaggerPaths,
    },
  },
  apis: ['./src/routes/*.ts', './src/microservices/**/*.ts'], // Paths to files containing OpenAPI definitions
};

// Generate Swagger specification
export const swaggerSpec = swaggerJsdoc(swaggerOptions as any);

// Export individual components for potential reuse
export { fileStorageSwaggerDefinitions, fileStorageSwaggerPaths, authSwaggerDefinitions, authSwaggerPaths };
