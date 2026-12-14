import { Worker } from 'bullmq';
import { connectDatabase, disconnectDatabase } from './config/database';
import { connectRedis, disconnectRedis } from './config/redis';
import {
  analyticsQueue,
  deadLetterQueue,
  emailQueue,
  notificationQueue,
  workflowQueue,
} from './jobs/queues';
import { createAnalyticsWorker } from './jobs/workers/analyticsWorker';
import { createEmailWorker } from './jobs/workers/emailWorker';
import { createNotificationWorker } from './jobs/workers/notificationWorker';
import { createWorkflowWorker } from './jobs/workers/workflowWorker';
import { logger } from './utils/logger';

const SHUTDOWN_TIMEOUT_MS = 15_000;
const OVERDUE_CRON_PATTERN = '*/5 * * * *';

let workers: Worker[] = [];
let isShuttingDown = false;

async function scheduleRecurringJobs(): Promise<void> {
  await analyticsQueue.add(
    'detect-overdue',
    {
      orgId: 'system',
      type: 'detect-overdue',
    },
    {
      repeat: {
        pattern: OVERDUE_CRON_PATTERN,
      },
      jobId: 'scheduled:detect-overdue',
    },
  );

  logger.info('Scheduled recurring worker jobs', {
    detectOverdueCron: OVERDUE_CRON_PATTERN,
  });
}

async function gracefulShutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  logger.info(`Worker process received ${signal}. Shutting down gracefully...`);

  const forceTimer = setTimeout(() => {
    logger.error('Worker graceful shutdown timed out; forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceTimer.unref();

  try {
    await Promise.allSettled(workers.map((worker) => worker.close()));
    await Promise.allSettled([
      emailQueue.close(),
      notificationQueue.close(),
      workflowQueue.close(),
      analyticsQueue.close(),
      deadLetterQueue.close(),
    ]);
    await Promise.allSettled([disconnectDatabase(), disconnectRedis()]);

    clearTimeout(forceTimer);
    logger.info('All WorkSphere workers closed cleanly');
    process.exit(0);
  } catch (err) {
    clearTimeout(forceTimer);
    logger.error('Error during worker shutdown', err);
    process.exit(1);
  }
}

async function startWorkers(): Promise<void> {
  try {
    await connectDatabase();
    await connectRedis();

    workers = [
      createEmailWorker(),
      createNotificationWorker(),
      createWorkflowWorker(),
      createAnalyticsWorker(),
    ];

    await scheduleRecurringJobs();

    logger.info('WorkSphere background worker process started successfully', {
      workerCount: workers.length,
      queues: ['email', 'notification', 'workflow', 'analytics'],
    });
  } catch (err) {
    logger.error('Failed to start WorkSphere worker process', err);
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
  logger.error('Worker unhandled rejection', reason);
  void gracefulShutdown('unhandledRejection');
});

process.on('uncaughtException', (err: Error) => {
  logger.error('Worker uncaught exception', err);
  void gracefulShutdown('uncaughtException');
});

void startWorkers();
