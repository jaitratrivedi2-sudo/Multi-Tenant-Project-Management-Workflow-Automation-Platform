import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { redisSubscriber } from '../../config/redis';
import { ApiError } from '../../utils/ApiError';
import { ApiResponse } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { logger } from '../../utils/logger';
import { parsePaginationParams } from '../../utils/pagination';
import { notificationsService } from './notifications.service';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const HEARTBEAT_INTERVAL_MS = 30_000;

const NotificationQuerySchema = z.object({
  isRead: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === 'true')),
  unreadOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val === 'true' ? false : undefined)),
  orgId: z.string().uuid().optional(),
});

// Track active SSE clients per Redis channel to avoid unsubscribing other tabs
const channelClients = new Map<string, Set<Response>>();

function assertUuid(value: string, fieldName: string): string {
  if (!UUID_REGEX.test(value)) {
    throw ApiError.badRequest(`Invalid ${fieldName} UUID format`);
  }
  return value;
}

function resolveOptionalOrgId(req: Request): string | undefined {
  const raw =
    req.orgId ??
    req.header('x-org-id')?.trim() ??
    (typeof req.query.orgId === 'string' ? req.query.orgId.trim() : undefined);

  if (!raw) {
    return undefined;
  }

  if (!UUID_REGEX.test(raw)) {
    throw ApiError.badRequest('Invalid organization identifier format');
  }

  return raw;
}

async function ensureSubscriberConnected(): Promise<void> {
  if (redisSubscriber.status === 'wait' || redisSubscriber.status === 'end') {
    await redisSubscriber.connect();
  }
}

/**
 * Allows EventSource clients (which cannot set custom headers) to supply `?token=`
 * while preserving the standard `authenticate` middleware check.
 */
export function sseAuthFromQuery(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.headers.authorization && typeof req.query.token === 'string') {
    const token = req.query.token.trim();
    if (token) {
      req.headers.authorization = `Bearer ${token}`;
    }
  }
  next();
}

export class NotificationsController {
  public streamSse = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw ApiError.unauthorized('Authentication is required');
    }

    const userId = req.user.userId;
    const channel = `sse:user:${userId}`;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    res.write(': connected\n\n');

    await ensureSubscriberConnected();

    let subscribers = channelClients.get(channel);
    const shouldSubscribe = !subscribers || subscribers.size === 0;
    if (!subscribers) {
      subscribers = new Set<Response>();
      channelClients.set(channel, subscribers);
    }
    subscribers.add(res);

    if (shouldSubscribe) {
      await redisSubscriber.subscribe(channel);
    }

    const onMessage = (incomingChannel: string, message: string) => {
      if (incomingChannel !== channel || res.writableEnded) {
        return;
      }
      res.write(`data: ${message}\n\n`);
    };

    redisSubscriber.on('message', onMessage);

    const heartbeatTimer = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': heartbeat\n\n');
      }
    }, HEARTBEAT_INTERVAL_MS);

    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) {
        return;
      }
      cleanedUp = true;
      clearInterval(heartbeatTimer);
      redisSubscriber.off('message', onMessage);

      const clients = channelClients.get(channel);
      if (clients) {
        clients.delete(res);
        if (clients.size === 0) {
          channelClients.delete(channel);
          void redisSubscriber.unsubscribe(channel).catch((err) => {
            logger.warn('Failed to unsubscribe Redis SSE channel', {
              channel,
              error: err,
            });
          });
        }
      }

      if (!res.writableEnded) {
        res.end();
      }
    };

    req.on('close', cleanup);
    req.on('aborted', cleanup);
  });

  public getNotifications = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw ApiError.unauthorized('Authentication is required');
    }

    const parsed = NotificationQuerySchema.parse(req.query);
    const orgId = resolveOptionalOrgId(req) ?? parsed.orgId;
    const pagination = parsePaginationParams(
      req.query as Record<string, unknown>,
    );

    const isReadFilter =
      parsed.isRead !== undefined ? parsed.isRead : parsed.unreadOnly;

    const result = await notificationsService.getNotifications(
      req.user.userId,
      orgId,
      pagination,
      { isRead: isReadFilter },
    );

    res
      .status(200)
      .json(
        ApiResponse.success(
          result.items,
          'Notifications retrieved successfully',
          result.pagination,
        ),
      );
  });

  public markAsRead = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw ApiError.unauthorized('Authentication is required');
    }

    const notificationId = assertUuid(req.params.id, 'notificationId');
    const updated = await notificationsService.markAsRead(
      notificationId,
      req.user.userId,
    );

    res
      .status(200)
      .json(ApiResponse.success(updated, 'Notification marked as read'));
  });

  public markAllAsRead = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw ApiError.unauthorized('Authentication is required');
    }

    const orgId = resolveOptionalOrgId(req);
    const result = await notificationsService.markAllAsRead(
      req.user.userId,
      orgId,
    );

    res
      .status(200)
      .json(ApiResponse.success(result, 'All notifications marked as read'));
  });

  public deleteNotification = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.user) {
        throw ApiError.unauthorized('Authentication is required');
      }

      const notificationId = assertUuid(req.params.id, 'notificationId');
      await notificationsService.deleteNotification(
        notificationId,
        req.user.userId,
      );

      res
        .status(200)
        .json(ApiResponse.success(null, 'Notification deleted successfully'));
    },
  );

  public getUnreadCount = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw ApiError.unauthorized('Authentication is required');
    }

    const orgId = resolveOptionalOrgId(req);
    const count = await notificationsService.getUnreadCount(
      req.user.userId,
      orgId,
    );

    res
      .status(200)
      .json(
        ApiResponse.success(
          { count, unreadCount: count },
          'Unread count retrieved successfully',
        ),
      );
  });
}

export const notificationsController = new NotificationsController();
export default notificationsController;
