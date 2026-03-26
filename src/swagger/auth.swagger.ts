import { zodToJsonSchema } from 'zod-to-json-schema';
import { authRegistrationSchema, authLoginSchema, refreshTokenSchema, authPasswordResetRequestSchema, authPasswordResetSchema } from '../microservices/auth-service/auth.validation';
import { z } from 'zod';

// Response schemas
const UserResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    _id: z.string(),
    name: z.string(),
    email: z.string(),
    role: z.string(),
    subscription: z.string().optional(),
    isActive: z.boolean(),
    createdAt: z.string(),
    updatedAt: z.string()
  })
});

const ErrorResponseSchema = z.object({
  success: z.literal(false),
  error: z.string().describe('Error message')
});

const LoginResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    user: z.object({
      _id: z.string(),
      name: z.string(),
      email: z.string(),
      role: z.string(),
      subscription: z.string().optional(),
      isActive: z.boolean(),
      createdAt: z.string(),
      updatedAt: z.string()
    }),
    accessToken: z.string().describe('JWT access token'),
    refreshToken: z.string().describe('JWT refresh token'),
    expiresIn: z.number().describe('Access token expiry in seconds')
  }),
  message: z.string()
});

// Swagger definitions
export const authSwaggerDefinitions = {
  components: {
    schemas: {
      AuthRegistrationRequest: zodToJsonSchema(authRegistrationSchema as any),
      AuthLoginRequest: zodToJsonSchema(authLoginSchema as any),
      RefreshTokenRequest: zodToJsonSchema(refreshTokenSchema as any),
      PasswordResetRequest: zodToJsonSchema(authPasswordResetRequestSchema as any),
      PasswordResetResponse: zodToJsonSchema(authPasswordResetSchema as any),
      LoginResponse: zodToJsonSchema(LoginResponseSchema as any),
      UserResponse: zodToJsonSchema(UserResponseSchema as any),
      ErrorResponse: zodToJsonSchema(ErrorResponseSchema as any),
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
  tags: [{ name: 'Authentication', description: 'User authentication operations' }],
};

// Swagger paths
export const authSwaggerPaths = {
  '/api/auth/register': {
    post: {
      tags: ['Authentication'],
      summary: 'Register a new user',
      description: 'Create a new user account with email and password',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/AuthRegistrationRequest' },
          },
        },
      },
      responses: {
        201: {
          description: 'User registered successfully',
          schema: { $ref: '#/components/schemas/UserResponse' },
        },
        400: {
          description: 'Bad request - Validation failed or user already exists',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        500: {
          description: 'Internal server error',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
      },
    },
  },

  '/api/auth/login': {
    post: {
      tags: ['Authentication'],
      summary: 'User login',
      description: 'Authenticate user with email and password, return JWT tokens',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/AuthLoginRequest' },
          },
        },
      },
      responses: {
        200: {
          description: 'Login successful',
          schema: { $ref: '#/components/schemas/LoginResponse' },
        },
        400: {
          description: 'Bad request - Invalid credentials or account issues',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        429: {
          description: 'Too many requests - Rate limit exceeded',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        500: {
          description: 'Internal server error',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
      },
    },
  },

  '/api/auth/logout': {
    post: {
      tags: ['Authentication'],
      summary: 'User logout',
      description: 'Logout user and revoke tokens',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Logout successful',
          schema: {
            allOf: [
              { $ref: '#/components/schemas/SuccessResponse' },
              {
                type: 'object',
                properties: {
                  message: { type: 'string', example: 'Logout successful' },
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

  '/api/auth/refresh-token': {
    post: {
      tags: ['Authentication'],
      summary: 'Refresh access token',
      description: 'Generate new access token using refresh token',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/RefreshTokenRequest' },
          },
        },
      },
      responses: {
        200: {
          description: 'Token refreshed successfully',
          schema: {
            allOf: [
              { $ref: '#/components/schemas/SuccessResponse' },
              {
                type: 'object',
                properties: {
                  data: {
                    type: 'object',
                    properties: {
                      accessToken: { type: 'string', description: 'New JWT access token' },
                      expiresIn: { type: 'number', description: 'Token expiry in seconds' },
                    },
                  },
                },
              },
            ],
          },
        },
        400: {
          description: 'Bad request - Invalid refresh token',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        500: {
          description: 'Internal server error',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
      },
    },
  },

  '/api/auth/current-user': {
    get: {
      tags: ['Authentication'],
      summary: 'Get current user info',
      description: 'Get information about the currently authenticated user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'User information retrieved successfully',
          schema: { $ref: '#/components/schemas/UserResponse' },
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

  '/api/auth/forget-password': {
    post: {
      tags: ['Authentication'],
      summary: 'Request password reset',
      description: 'Send password reset email to user',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/PasswordResetRequest' },
          },
        },
      },
      responses: {
        200: {
          description: 'Password reset email sent',
          schema: {
            allOf: [
              { $ref: '#/components/schemas/SuccessResponse' },
              {
                type: 'object',
                properties: {
                  message: { type: 'string', example: 'Password reset email sent' },
                },
              },
            ],
          },
        },
        400: {
          description: 'Bad request - Email not found',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        429: {
          description: 'Too many requests - Rate limit exceeded',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        500: {
          description: 'Internal server error',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
      },
    },
  },

  '/api/auth/reset-password': {
    post: {
      tags: ['Authentication'],
      summary: 'Reset password',
      description: 'Reset user password using reset token',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/PasswordResetRequest' },
          },
        },
      },
      responses: {
        200: {
          description: 'Password reset successful',
          schema: {
            allOf: [
              { $ref: '#/components/schemas/SuccessResponse' },
              {
                type: 'object',
                properties: {
                  message: { type: 'string', example: 'Password reset successful' },
                },
              },
            ],
          },
        },
        400: {
          description: 'Bad request - Invalid token or passwords do not match',
          schema: { $ref: '#/components/schemas/ErrorResponse' },
        },
        429: {
          description: 'Too many requests - Rate limit exceeded',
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
