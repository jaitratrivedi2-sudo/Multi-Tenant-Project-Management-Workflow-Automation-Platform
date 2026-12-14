import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import {
  notificationsController,
  sseAuthFromQuery,
} from './notifications.controller';

const router = Router();

/**
 * @openapi
 * /notifications/sse:
 *   get:
 *     tags: [Notifications]
 *     summary: Server-Sent Events stream for real-time user notifications
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: SSE event stream established
 *       401:
 *         description: Unauthorized
 */
router.get(
  '/sse',
  sseAuthFromQuery,
  authenticate,
  notificationsController.streamSse,
);

/**
 * @openapi
 * /notifications:
 *   get:
 *     tags: [Notifications]
 *     summary: List paginated notifications for the authenticated user
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: isRead
 *         schema: { type: boolean }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20 }
 *     responses:
 *       200:
 *         description: Paginated notifications list
 */
router.get('/', authenticate, notificationsController.getNotifications);

/**
 * @openapi
 * /notifications/unread-count:
 *   get:
 *     tags: [Notifications]
 *     summary: Get unread notification count for the authenticated user
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Unread notification count
 */
router.get(
  '/unread-count',
  authenticate,
  notificationsController.getUnreadCount,
);

/**
 * @openapi
 * /notifications/read-all:
 *   patch:
 *     tags: [Notifications]
 *     summary: Mark all notifications as read for the authenticated user
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Notifications marked as read
 */
router.patch('/read-all', authenticate, notificationsController.markAllAsRead);

/**
 * @openapi
 * /notifications/{id}/read:
 *   patch:
 *     tags: [Notifications]
 *     summary: Mark a single notification as read
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Notification marked as read
 *       404:
 *         description: Notification not found
 */
router.patch('/:id/read', authenticate, notificationsController.markAsRead);

/**
 * @openapi
 * /notifications/{id}:
 *   delete:
 *     tags: [Notifications]
 *     summary: Delete a notification belonging to the authenticated user
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Notification deleted
 *       404:
 *         description: Notification not found
 */
router.delete('/:id', authenticate, notificationsController.deleteNotification);

export const notificationsRoutes = router;
export default router;
