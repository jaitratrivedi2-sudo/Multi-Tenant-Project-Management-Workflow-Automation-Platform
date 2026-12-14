import http from 'http';
import { app } from './app';
import { config } from './config/env';
import { connectDatabase, disconnectDatabase } from './config/database';
import { connectRedis, disconnectRedis } from './config/redis';
import { logger } from './utils/logger';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const server = http.createServer(app);
let isShuttingDown = false;

async function gracefulShutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  logger.info(`Received ${signal}. Starting graceful shutdown...`);

  const forceExitTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out; forcing process exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExitTimer.unref();

  try {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
    });
    logger.info('HTTP server closed');

    await Promise.all([disconnectDatabase(), disconnectRedis()]);
    clearTimeout(forceExitTimer);
    logger.info('Graceful shutdown completed');
    process.exit(0);
  } catch (err) {
    clearTimeout(forceExitTimer);
    logger.error('Error during graceful shutdown', err);
    process.exit(1);
  }
}

async function startServer(): Promise<void> {
  try {
    try {
      await connectDatabase();
    } catch (dbErr) {
      logger.error('PostgreSQL database connection failed on startup. Server running with database offline.', dbErr);
    }

    try {
      await connectRedis();
    } catch (redisErr) {
      logger.error('Redis connection failed on startup. Server running with Redis offline.', redisErr);
    }

    server.listen(config.port, () => {
      logger.info(`WorkSphere API server listening on port ${config.port}`, {
        environment: config.nodeEnv,
        docsUrl: `http://localhost:${config.port}/api/docs`,
      });
    });

    server.on('error', (err: NodeJS.ErrnoException) => {
      logger.error('HTTP server error', err);
      process.exit(1);
    });
  } catch (err) {
    logger.error('Failed to start WorkSphere API server', err);
    await Promise.allSettled([disconnectDatabase(), disconnectRedis()]);
    process.exit(1);
  }
}

process.on('SIGTERM', () => {
  void gracefulShutdown('SIGTERM');
});

process.on('SIGINT', () => {
  void gracefulShutdown('SIGINT');
});

process.on('unhandledRejection', (reason: unknown) => {
  logger.error('Unhandled Promise Rejection', reason);
  void gracefulShutdown('unhandledRejection');
});

process.on('uncaughtException', (err: Error) => {
  logger.error('Uncaught Exception', err);
  void gracefulShutdown('uncaughtException');
});

void startServer();

export { server };
