import path from 'path';
import express, { Express, NextFunction, Request, Response, Router } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { config } from './config/env';
import { prisma } from './config/database';
import { redis } from './config/redis';
import { swaggerSpec } from './config/swagger';
import { requestLogger } from './middleware/requestLogger';
import { apiLimiter, authLimiter } from './middleware/rateLimiter';
import { errorHandler } from './middleware/errorHandler';
import { authRoutes } from './modules/auth/auth.routes';
import { analyticsRoutes } from './modules/analytics/analytics.routes';
import { auditLogsRoutes } from './modules/audit-logs/auditLogs.routes';
import { notificationsController, sseAuthFromQuery } from './modules/notifications/notifications.controller';
import { notificationsRoutes } from './modules/notifications/notifications.routes';
import { organizationsRoutes } from './modules/organizations/organizations.routes';
import { projectsRoutes } from './modules/projects/projects.routes';
import { projectTasksRoutes, tasksRoutes } from './modules/tasks/tasks.routes';
import { teamsRoutes } from './modules/teams/teams.routes';
import { usersRoutes } from './modules/users/users.routes';
import { workflowsRoutes } from './modules/workflows/workflows.routes';
import { authenticate } from './middleware/authenticate';
import { ApiError } from './utils/ApiError';
import { ApiResponse } from './utils/ApiResponse';
import { asyncHandler } from './utils/asyncHandler';

export const app: Express = express();

// Trust first reverse-proxy hop (Nginx) for accurate client IP & rate limiting
app.set('trust proxy', 1);

// Security headers
app.use(helmet());

// CORS configuration supporting single or comma-separated allowed origins
const allowedOrigins = config.frontendUrl
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(ApiError.forbidden(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Org-Id',
      'X-Service-Secret',
    ],
  }),
);

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// HTTP request logging
app.use(requestLogger);

/**
 * @openapi
 * /health:
 *   get:
 *     tags:
 *       - System
 *     summary: Platform health and readiness check
 *     security: []
 *     responses:
 *       200:
 *         description: All backing services are healthy
 *       503:
 *         description: One or more backing services are degraded
 */
const healthCheckHandler = asyncHandler(async (_req: Request, res: Response) => {
  let databaseStatus: 'up' | 'down' = 'down';
  let redisStatus: 'up' | 'down' = 'down';

  try {
    await prisma.$queryRaw`SELECT 1`;
    databaseStatus = 'up';
  } catch {
    databaseStatus = 'down';
  }

  try {
    if (redis.status === 'ready') {
      const pong = await redis.ping();
      redisStatus = pong === 'PONG' ? 'up' : 'down';
    }
  } catch {
    redisStatus = 'down';
  }

  const allHealthy = databaseStatus === 'up' && redisStatus === 'up';
  const statusCode = allHealthy ? 200 : 503;

  res.status(statusCode).json(
    ApiResponse.success(
      {
        status: allHealthy ? 'ok' : 'degraded',
        uptimeSeconds: Number(process.uptime().toFixed(2)),
        timestamp: new Date().toISOString(),
        services: {
          database: databaseStatus,
          redis: redisStatus,
        },
      },
      allHealthy ? 'WorkSphere API is healthy' : 'WorkSphere API is degraded',
    ),
  );
});

// Top-level health probe (used by Docker/Nginx)
app.get('/health', healthCheckHandler);

// Swagger / OpenAPI documentation
app.use(
  '/api/docs',
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    explorer: true,
    customSiteTitle: 'WorkSphere API Docs',
  }),
);

app.get('/api/docs.json', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

// Serve local uploads when STORAGE_TYPE=local
if (config.storage.type === 'local') {
  app.use('/uploads', express.static(path.resolve(config.storage.localPath)));
}

// Rate limiting
app.use('/api/v1/auth', authLimiter);
app.use('/api/v1', apiLimiter);

// Versioned API v1 router
const apiV1Router = Router();
apiV1Router.get('/health', healthCheckHandler);

// Phase 2 & 3 routes
apiV1Router.use('/auth', authRoutes);
apiV1Router.use('/users', usersRoutes);

// Phase 4 nested tenant resource routes (mounted before /organizations to prevent parameter shadowing)
apiV1Router.use(
  '/organizations/:orgId/projects/:projectId/tasks',
  projectTasksRoutes,
);
apiV1Router.use('/organizations/:orgId/projects', projectsRoutes);
apiV1Router.use('/organizations/:orgId/tasks', tasksRoutes);
apiV1Router.use('/organizations/:orgId/teams', teamsRoutes);

apiV1Router.use('/organizations', organizationsRoutes);
apiV1Router.use('/orgs/:orgId/teams', teamsRoutes);
apiV1Router.use('/teams', teamsRoutes);

// Convenience header-scoped aliases (X-Org-Id)
apiV1Router.use('/projects/:projectId/tasks', projectTasksRoutes);
apiV1Router.use('/projects', projectsRoutes);
apiV1Router.use('/tasks', tasksRoutes);

// Phase 5 routes (Notifications + SSE, Audit Logs, Analytics Proxy, Workflows)
apiV1Router.get(
  '/sse',
  sseAuthFromQuery,
  authenticate,
  notificationsController.streamSse,
);
apiV1Router.use('/notifications', notificationsRoutes);
apiV1Router.use('/', auditLogsRoutes);
apiV1Router.use('/', analyticsRoutes);
apiV1Router.use('/', workflowsRoutes);

app.use('/api/v1', apiV1Router);

// 404 handler for unmatched routes
app.use((req: Request, _res: Response, next: NextFunction) => {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
});

// Global error handler (must be registered last)
app.use(errorHandler);

export default app;
