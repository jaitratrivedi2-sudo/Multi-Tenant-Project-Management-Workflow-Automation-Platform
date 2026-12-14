import { OrgRole } from '@prisma/client';
import { Router } from 'express';
import { tasksController } from './tasks.controller';
import { authenticate } from '../../middleware/authenticate';
import { tenantIsolation } from '../../middleware/tenantIsolation';
import { requireRole } from '../../middleware/rbac';
import { auditLog } from '../../middleware/auditLogger';
import { uploadSingle } from '../../middleware/upload';

/**
 * Project-scoped task routes:
 * Mounted at /api/v1/organizations/:orgId/projects/:projectId/tasks
 */
const projectTasksRouter = Router({ mergeParams: true });

/**
 * @openapi
 * /organizations/{orgId}/projects/{projectId}/tasks:
 *   get:
 *     tags: [Tasks]
 *     summary: List tasks in a project with filters and pagination
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [TODO, IN_PROGRESS, IN_REVIEW, DONE, CANCELLED] }
 *       - in: query
 *         name: priority
 *         schema: { type: string, enum: [LOW, MEDIUM, HIGH, CRITICAL] }
 *       - in: query
 *         name: assigneeId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: isOverdue
 *         schema: { type: boolean }
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Paginated project tasks
 */
projectTasksRouter.get(
  '/',
  authenticate,
  tenantIsolation,
  tasksController.getTasks,
);

/**
 * @openapi
 * /organizations/{orgId}/projects/{projectId}/tasks:
 *   post:
 *     tags: [Tasks]
 *     summary: Create a task in a project
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title]
 *             properties:
 *               title: { type: string }
 *               description: { type: string }
 *               status: { type: string, enum: [TODO, IN_PROGRESS, IN_REVIEW, DONE, CANCELLED] }
 *               priority: { type: string, enum: [LOW, MEDIUM, HIGH, CRITICAL] }
 *               assigneeId: { type: string, format: uuid }
 *               dueDate: { type: string, format: date-time }
 *               milestoneId: { type: string, format: uuid }
 *               parentId: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Task created
 */
projectTasksRouter.post(
  '/',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN, OrgRole.MEMBER),
  auditLog('TASK_CREATED', 'Task'),
  tasksController.createTask,
);

/**
 * Organization-scoped task routes:
 * Mounted at /api/v1/organizations/:orgId/tasks
 */
const tasksRouter = Router({ mergeParams: true });

tasksRouter.get('/', authenticate, tenantIsolation, tasksController.getTasks);

tasksRouter.patch(
  '/bulk',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN, OrgRole.MEMBER),
  auditLog('TASKS_BULK_UPDATED', 'Task'),
  tasksController.bulkUpdateTasks,
);

/**
 * @openapi
 * /organizations/{orgId}/tasks/{taskId}:
 *   get:
 *     tags: [Tasks]
 *     summary: Get full task details (cross-project lookup within organization)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: taskId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Task details
 *       404:
 *         description: Task not found
 */
tasksRouter.get(
  '/:taskId',
  authenticate,
  tenantIsolation,
  tasksController.getTask,
);

/**
 * @openapi
 * /organizations/{orgId}/tasks/{taskId}:
 *   patch:
 *     tags: [Tasks]
 *     summary: Update a task with optimistic locking (returns 409 on version mismatch)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: taskId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [version]
 *             properties:
 *               version: { type: integer }
 *               title: { type: string }
 *               description: { type: string }
 *               status: { type: string, enum: [TODO, IN_PROGRESS, IN_REVIEW, DONE, CANCELLED] }
 *               priority: { type: string, enum: [LOW, MEDIUM, HIGH, CRITICAL] }
 *               assigneeId: { type: string, format: uuid, nullable: true }
 *               dueDate: { type: string, format: date-time, nullable: true }
 *     responses:
 *       200:
 *         description: Task updated
 *       409:
 *         description: Version conflict (task modified by another user)
 */
tasksRouter.patch(
  '/:taskId',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN, OrgRole.MEMBER),
  auditLog('TASK_UPDATED', 'Task'),
  tasksController.updateTask,
);

/**
 * @openapi
 * /organizations/{orgId}/tasks/{taskId}:
 *   delete:
 *     tags: [Tasks]
 *     summary: Delete a task
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: taskId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Task deleted
 */
tasksRouter.delete(
  '/:taskId',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN, OrgRole.MEMBER),
  auditLog('TASK_DELETED', 'Task'),
  tasksController.deleteTask,
);

/**
 * @openapi
 * /organizations/{orgId}/tasks/{taskId}/subtasks:
 *   get:
 *     tags: [Tasks]
 *     summary: List subtasks of a parent task
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: taskId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Subtasks list
 */
tasksRouter.get(
  '/:taskId/subtasks',
  authenticate,
  tenantIsolation,
  tasksController.getSubtasks,
);

/**
 * @openapi
 * /organizations/{orgId}/tasks/{taskId}/comments:
 *   get:
 *     tags: [Tasks]
 *     summary: Get paginated comments on a task
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: taskId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Paginated task comments
 */
tasksRouter.get(
  '/:taskId/comments',
  authenticate,
  tenantIsolation,
  tasksController.getComments,
);

/**
 * @openapi
 * /organizations/{orgId}/tasks/{taskId}/comments:
 *   post:
 *     tags: [Tasks]
 *     summary: Add a comment to a task
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: taskId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [content]
 *             properties:
 *               content: { type: string }
 *     responses:
 *       201:
 *         description: Comment created
 */
tasksRouter.post(
  '/:taskId/comments',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN, OrgRole.MEMBER),
  tasksController.createComment,
);

/**
 * @openapi
 * /organizations/{orgId}/tasks/{taskId}/comments/{commentId}:
 *   patch:
 *     tags: [Tasks]
 *     summary: Edit a task comment (author only)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: taskId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: commentId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Comment updated
 */
tasksRouter.patch(
  '/:taskId/comments/:commentId',
  authenticate,
  tenantIsolation,
  tasksController.updateComment,
);

/**
 * @openapi
 * /organizations/{orgId}/tasks/{taskId}/comments/{commentId}:
 *   delete:
 *     tags: [Tasks]
 *     summary: Delete a task comment
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: taskId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: commentId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Comment deleted
 */
tasksRouter.delete(
  '/:taskId/comments/:commentId',
  authenticate,
  tenantIsolation,
  tasksController.deleteComment,
);

/**
 * @openapi
 * /organizations/{orgId}/tasks/{taskId}/attachments:
 *   get:
 *     tags: [Tasks]
 *     summary: List file attachments for a task
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: taskId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Task attachments list
 */
tasksRouter.get(
  '/:taskId/attachments',
  authenticate,
  tenantIsolation,
  tasksController.getAttachments,
);

/**
 * @openapi
 * /organizations/{orgId}/tasks/{taskId}/attachments:
 *   post:
 *     tags: [Tasks]
 *     summary: Upload a file attachment to a task
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: taskId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [file]
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       201:
 *         description: Attachment uploaded
 */
tasksRouter.post(
  '/:taskId/attachments',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN, OrgRole.MEMBER),
  uploadSingle,
  tasksController.uploadAttachment,
);

/**
 * @openapi
 * /organizations/{orgId}/tasks/{taskId}/attachments/{attachmentId}:
 *   delete:
 *     tags: [Tasks]
 *     summary: Delete a file attachment from a task
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: taskId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: attachmentId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Attachment deleted
 */
tasksRouter.delete(
  '/:taskId/attachments/:attachmentId',
  authenticate,
  tenantIsolation,
  tasksController.deleteAttachment,
);

export const projectTasksRoutes = projectTasksRouter;
export const tasksRoutes = tasksRouter;
export default tasksRouter;
