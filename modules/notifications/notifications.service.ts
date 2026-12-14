import { Notification, Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import {
  PaginationMeta,
  PaginationParams,
  formatPagination,
} from '../../utils/pagination';

export interface NotificationFilterInput {
  isRead?: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

export class NotificationsService {
  public async getNotifications(
    userId: string,
    orgId: string | undefined,
    pagination: PaginationParams,
    filter: NotificationFilterInput = {},
  ): Promise<PaginatedResult<Notification>> {
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(orgId ? { orgId } : {}),
      ...(filter.isRead !== undefined ? { isRead: filter.isRead } : {}),
    };

    const [total, items] = await Promise.all([
      prisma.notification.count({ where }),
      prisma.notification.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      items,
      pagination: formatPagination(total, pagination.page, pagination.limit),
    };
  }

  public async markAsRead(
    notificationId: string,
    userId: string,
  ): Promise<Notification> {
    const existing = await prisma.notification.findUnique({
      where: { id: notificationId },
    });

    if (!existing) {
      throw ApiError.notFound('Notification not found');
    }

    if (existing.userId !== userId) {
      throw ApiError.forbidden(
        'You do not have permission to modify this notification',
      );
    }

    if (existing.isRead) {
      return existing;
    }

    return prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });
  }

  public async markAllAsRead(
    userId: string,
    orgId?: string,
  ): Promise<{ count: number }> {
    const result = await prisma.notification.updateMany({
      where: {
        userId,
        ...(orgId ? { orgId } : {}),
        isRead: false,
      },
      data: { isRead: true },
    });

    return { count: result.count };
  }

  public async deleteNotification(
    notificationId: string,
    userId: string,
  ): Promise<void> {
    const existing = await prisma.notification.findUnique({
      where: { id: notificationId },
      select: { id: true, userId: true },
    });

    if (!existing) {
      throw ApiError.notFound('Notification not found');
    }

    if (existing.userId !== userId) {
      throw ApiError.forbidden(
        'You do not have permission to delete this notification',
      );
    }

    await prisma.notification.delete({
      where: { id: notificationId },
    });
  }

  public async getUnreadCount(
    userId: string,
    orgId?: string,
  ): Promise<number> {
    return prisma.notification.count({
      where: {
        userId,
        ...(orgId ? { orgId } : {}),
        isRead: false,
      },
    });
  }
}

export const notificationsService = new NotificationsService();
export default notificationsService;
