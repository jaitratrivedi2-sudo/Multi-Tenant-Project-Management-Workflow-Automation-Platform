import path from 'path';
import {
  Attachment,
  Comment,
  OrgRole,
  Prisma,
  Priority,
  Task,
  TaskStatus,
} from '@prisma/client';
import { config } from '../../config/env';
import { prisma } from '../../config/database';
import { enqueueNotification, enqueueWorkflowCheck } from '../../jobs/queues';
import { getStorageService } from '../../integrations/storage/storageService';
import { projectsService } from '../projects/projects.service';
import { ApiError } from '../../utils/ApiError';
import { recordActivity } from '../../utils/activity';
import { logger } from '../../utils/logger';
import {
  PaginationMeta,
  PaginationParams,
  formatPagination,
} from '../../utils/pagination';
import {
  BulkUpdateTasksInput,
  CreateTaskInput,
  TaskFilterInput,
  UpdateTaskInput,
} from './tasks.types';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
} as const;

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

function sanitizeFilename(originalName: string): string {
  const base = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base || 'attachment';
}

function extractStorageKeyFromUrl(url: string): string {
  if (url.startsWith('/uploads/')) {
    return url.slice('/uploads/'.length);
  }
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname.replace(/^\/+/, '');
    const bucket = config.storage.aws.bucket;
    if (bucket && pathname.startsWith(`${bucket}/`)) {
      return pathname.slice(bucket.length + 1);
    }
    return pathname;
  } catch {
    return url.replace(/^\/+/, '');
  }
}

export class TasksService {
  private async queueNotificationJob(payload: {
    userId: string;
    orgId: string;
    type: string;
    title: string;
    message: string;
    metadata: Record<string, unknown>;
  }): Promise<void> {
    try {
      await prisma.notification.create({
        data: {
          userId: payload.userId,
          orgId: payload.orgId,
          type: payload.type,
          title: payload.title,
          message: payload.message,
          metadata: payload.metadata as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      logger.warn('Failed to persist in-app notification', err);
    }

    if (config.isTest) {
      return;
    }

    await enqueueNotification({
      userId: payload.userId,
      orgId: payload.orgId,
      type: payload.type,
      title: payload.title,
      message: payload.message,
      metadata: payload.metadata,
      idempotencyKey: `${payload.type}:${payload.userId}:${String(payload.metadata.taskId ?? Date.now())}`,
    });
  }

  private async triggerWorkflowCheck(payload: {
    orgId: string;
    projectId: string;
    taskId: string;
    event: string;
    actorId: string;
    data: Record<string, unknown>;
  }): Promise<void> {
    const matchingRulesCount = await prisma.workflowRule.count({
      where: {
        orgId: payload.orgId,
        isActive: true,
        triggerEvent: payload.event,
        OR: [{ projectId: null }, { projectId: payload.projectId }],
      },
    });

    if (matchingRulesCount === 0 || config.isTest) {
      return;
    }

    await enqueueWorkflowCheck({
      orgId: payload.orgId,
      triggerEvent: payload.event,
      contextData: {
        projectId: payload.projectId,
        taskId: payload.taskId,
        actorId: payload.actorId,
        ...payload.data,
      },
    });
  }

  private async assertProjectInOrg(
    orgId: string,
    projectId: string,
  ): Promise<{ id: string; orgId: string; name: string }> {
    const project = await prisma.project.findFirst({
      where: { id: projectId, orgId },
      select: { id: true, orgId: true, name: true },
    });

    if (!project) {
      throw ApiError.notFound('Project not found in this organization');
    }

    return project;
  }

  private async assertTaskInOrg(
    orgId: string,
    taskId: string,
  ): Promise<Task & { project: { id: string; orgId: string; name: string } }> {
    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        project: { orgId },
      },
      include: {
        project: { select: { id: true, orgId: true, name: true } },
      },
    });

    if (!task) {
      throw ApiError.notFound('Task not found in this organization');
    }

    return task;
  }

  private async validateTaskReferences(
    orgId: string,
    projectId: string,
    refs: {
      assigneeId?: string | null;
      milestoneId?: string | null;
      parentId?: string | null;
      selfTaskId?: string;
    },
  ): Promise<void> {
    if (refs.assigneeId) {
      const orgMember = await prisma.orgMember.findUnique({
        where: { orgId_userId: { orgId, userId: refs.assigneeId } },
        select: { id: true },
      });
      if (!orgMember) {
        throw ApiError.badRequest(
          'Task assignee must be a member of the organization',
        );
      }
    }

    if (refs.milestoneId) {
      const milestone = await prisma.milestone.findFirst({
        where: { id: refs.milestoneId, projectId },
        select: { id: true },
      });
      if (!milestone) {
        throw ApiError.badRequest(
          'Specified milestone does not belong to this project',
        );
      }
    }

    if (refs.parentId) {
      if (refs.selfTaskId && refs.parentId === refs.selfTaskId) {
        throw ApiError.badRequest('A task cannot be its own parent');
      }
      const parentTask = await prisma.task.findFirst({
        where: { id: refs.parentId, projectId },
        select: { id: true },
      });
      if (!parentTask) {
        throw ApiError.badRequest(
          'Parent task does not belong to this project',
        );
      }
    }
  }

  public async getTasks(
    orgId: string,
    projectId: string | undefined,
    filters: TaskFilterInput,
    pagination: PaginationParams,
  ): Promise<PaginatedResult<Task>> {
    const effectiveProjectId = projectId ?? filters.projectId;
    if (effectiveProjectId) {
      await this.assertProjectInOrg(orgId, effectiveProjectId);
    }

    const where: Prisma.TaskWhereInput = {
      project: { orgId },
      ...(effectiveProjectId ? { projectId: effectiveProjectId } : {}),
      ...(filters.status !== undefined ? { status: filters.status } : {}),
      ...(filters.priority !== undefined ? { priority: filters.priority } : {}),
      ...(filters.assigneeId !== undefined
        ? { assigneeId: filters.assigneeId }
        : {}),
      ...(filters.isOverdue !== undefined
        ? { isOverdue: filters.isOverdue }
        : {}),
      ...(filters.search
        ? {
            OR: [
              { title: { contains: filters.search, mode: 'insensitive' } },
              {
                description: {
                  contains: filters.search,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
    };

    const [total, tasks] = await Promise.all([
      prisma.task.count({ where }),
      prisma.task.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: [{ createdAt: 'desc' }],
        include: {
          assignee: { select: SAFE_USER_SELECT },
          createdBy: { select: SAFE_USER_SELECT },
          milestone: { select: { id: true, name: true, status: true } },
          _count: {
            select: {
              comments: true,
              attachments: true,
              subtasks: true,
            },
          },
        },
      }),
    ]);

    return {
      items: tasks,
      pagination: formatPagination(total, pagination.page, pagination.limit),
    };
  }

  public async getTask(orgId: string, taskId: string): Promise<Task> {
    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        project: { orgId },
      },
      include: {
        project: { select: { id: true, orgId: true, name: true } },
        assignee: { select: SAFE_USER_SELECT },
        createdBy: { select: SAFE_USER_SELECT },
        milestone: { select: { id: true, name: true, dueDate: true, status: true } },
        parent: { select: { id: true, title: true, status: true } },
        subtasks: {
          orderBy: { createdAt: 'asc' },
          include: { assignee: { select: SAFE_USER_SELECT } },
        },
        comments: {
          orderBy: { createdAt: 'asc' },
          include: { user: { select: SAFE_USER_SELECT } },
        },
        attachments: {
          orderBy: { createdAt: 'desc' },
          include: { uploadedBy: { select: SAFE_USER_SELECT } },
        },
        activityLogs: {
          orderBy: { createdAt: 'desc' },
          take: 25,
          include: { user: { select: SAFE_USER_SELECT } },
        },
      },
    });

    if (!task) {
      throw ApiError.notFound('Task not found in this organization');
    }

    return task;
  }

  public async createTask(
    orgId: string,
    projectId: string,
    data: CreateTaskInput,
    creatorId: string,
  ): Promise<Task> {
    await this.assertProjectInOrg(orgId, projectId);
    await this.validateTaskReferences(orgId, projectId, {
      assigneeId: data.assigneeId,
      milestoneId: data.milestoneId,
      parentId: data.parentId,
    });

    const status = data.status ?? TaskStatus.TODO;
    const isOverdue = Boolean(
      data.dueDate &&
        data.dueDate < new Date() &&
        status !== TaskStatus.DONE &&
        status !== TaskStatus.CANCELLED,
    );

    const task = await prisma.$transaction(async (tx) => {
      const created = await tx.task.create({
        data: {
          projectId,
          title: data.title,
          description: data.description ?? null,
          status,
          priority: data.priority ?? Priority.MEDIUM,
          assigneeId: data.assigneeId ?? null,
          createdById: creatorId,
          dueDate: data.dueDate ?? null,
          milestoneId: data.milestoneId ?? null,
          parentId: data.parentId ?? null,
          isOverdue,
        },
        include: {
          assignee: { select: SAFE_USER_SELECT },
          createdBy: { select: SAFE_USER_SELECT },
          milestone: { select: { id: true, name: true } },
        },
      });

      await recordActivity(
        {
          orgId,
          projectId,
          taskId: created.id,
          userId: creatorId,
          action: 'TASK_CREATED',
          afterState: {
            id: created.id,
            title: created.title,
            status: created.status,
            priority: created.priority,
            assigneeId: created.assigneeId,
            dueDate: created.dueDate,
          },
        },
        tx,
      );

      return created;
    });

    await projectsService.calculateProgress(projectId);

    await this.triggerWorkflowCheck({
      orgId,
      projectId,
      taskId: task.id,
      event: 'TASK_CREATED',
      actorId: creatorId,
      data: {
        status: task.status,
        priority: task.priority,
        assigneeId: task.assigneeId,
      },
    });

    if (task.assigneeId && task.assigneeId !== creatorId) {
      await this.queueNotificationJob({
        userId: task.assigneeId,
        orgId,
        type: 'TASK_ASSIGNED',
        title: 'New task assigned',
        message: `You were assigned to "${task.title}"`,
        metadata: { projectId, taskId: task.id },
      });
    }

    return task;
  }

  public async updateTask(
    orgId: string,
    taskId: string,
    data: UpdateTaskInput,
    userId: string,
  ): Promise<Task> {
    const currentTask = await this.assertTaskInOrg(orgId, taskId);

    if (currentTask.version !== data.version) {
      throw ApiError.conflict(
        'Task has been modified by another user. Please refresh and try again.',
        [
          {
            currentVersion: currentTask.version,
            yourVersion: data.version,
            currentTask: {
              status: currentTask.status,
              assigneeId: currentTask.assigneeId,
              updatedAt: currentTask.updatedAt,
            },
          },
        ],
      );
    }

    await this.validateTaskReferences(orgId, currentTask.projectId, {
      assigneeId: data.assigneeId,
      milestoneId: data.milestoneId,
      parentId: data.parentId,
      selfTaskId: taskId,
    });

    const nextStatus = data.status ?? currentTask.status;
    const nextDueDate =
      data.dueDate !== undefined ? data.dueDate : currentTask.dueDate;
    const nextIsOverdue =
      nextStatus === TaskStatus.DONE || nextStatus === TaskStatus.CANCELLED
        ? false
        : Boolean(nextDueDate && nextDueDate < new Date());

    const updatedTask = await prisma.$transaction(async (tx) => {
      const result = await tx.task.updateMany({
        where: {
          id: taskId,
          version: data.version,
        },
        data: {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.description !== undefined
            ? { description: data.description }
            : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(data.priority !== undefined ? { priority: data.priority } : {}),
          ...(data.assigneeId !== undefined
            ? { assigneeId: data.assigneeId }
            : {}),
          ...(data.dueDate !== undefined ? { dueDate: data.dueDate } : {}),
          ...(data.milestoneId !== undefined
            ? { milestoneId: data.milestoneId }
            : {}),
          ...(data.parentId !== undefined ? { parentId: data.parentId } : {}),
          isOverdue: nextIsOverdue,
          version: { increment: 1 },
        },
      });

      if (result.count === 0) {
        const latest = await tx.task.findUnique({ where: { id: taskId } });
        throw ApiError.conflict(
          'Task has been modified by another user. Please refresh and try again.',
          [
            {
              currentVersion: latest?.version ?? currentTask.version,
              yourVersion: data.version,
              currentTask: latest
                ? {
                    status: latest.status,
                    assigneeId: latest.assigneeId,
                    updatedAt: latest.updatedAt,
                  }
                : null,
            },
          ],
        );
      }

      const fresh = await tx.task.findUniqueOrThrow({
        where: { id: taskId },
        include: {
          assignee: { select: SAFE_USER_SELECT },
          createdBy: { select: SAFE_USER_SELECT },
          milestone: { select: { id: true, name: true } },
          _count: {
            select: { comments: true, attachments: true, subtasks: true },
          },
        },
      });

      await recordActivity(
        {
          orgId,
          projectId: currentTask.projectId,
          taskId,
          userId,
          action: 'TASK_UPDATED',
          beforeState: {
            title: currentTask.title,
            status: currentTask.status,
            priority: currentTask.priority,
            assigneeId: currentTask.assigneeId,
            dueDate: currentTask.dueDate,
            version: currentTask.version,
          },
          afterState: {
            title: fresh.title,
            status: fresh.status,
            priority: fresh.priority,
            assigneeId: fresh.assigneeId,
            dueDate: fresh.dueDate,
            version: fresh.version,
          },
        },
        tx,
      );

      return fresh;
    });

    if (
      data.status !== undefined &&
      data.status !== currentTask.status &&
      (data.status === TaskStatus.DONE ||
        currentTask.status === TaskStatus.DONE)
    ) {
      await projectsService.calculateProgress(currentTask.projectId);
    }

    if (data.status !== undefined && data.status !== currentTask.status) {
      await this.triggerWorkflowCheck({
        orgId,
        projectId: currentTask.projectId,
        taskId,
        event: 'TASK_STATUS_CHANGED',
        actorId: userId,
        data: {
          previousStatus: currentTask.status,
          status: updatedTask.status,
          priority: updatedTask.priority,
        },
      });
    }

    if (
      data.assigneeId &&
      data.assigneeId !== currentTask.assigneeId &&
      data.assigneeId !== userId
    ) {
      await this.queueNotificationJob({
        userId: data.assigneeId,
        orgId,
        type: 'TASK_ASSIGNED',
        title: 'Task assigned to you',
        message: `You were assigned to "${updatedTask.title}"`,
        metadata: { projectId: currentTask.projectId, taskId },
      });
    }

    return updatedTask;
  }

  public async bulkUpdateTasks(
    orgId: string,
    input: BulkUpdateTasksInput,
    userId: string,
  ): Promise<Task[]> {
    const tasks = await prisma.task.findMany({
      where: {
        id: { in: input.taskIds },
        project: { orgId },
      },
    });

    if (tasks.length !== input.taskIds.length) {
      throw ApiError.notFound(
        'One or more tasks were not found in this organization',
      );
    }

    const updatedTasks: Task[] = [];
    for (const task of tasks) {
      const updated = await this.updateTask(
        orgId,
        task.id,
        { ...input.updates, version: task.version },
        userId,
      );
      updatedTasks.push(updated);
    }

    return updatedTasks;
  }

  public async deleteTask(
    orgId: string,
    taskId: string,
    userId: string,
  ): Promise<void> {
    const task = await this.assertTaskInOrg(orgId, taskId);

    await prisma.$transaction(async (tx) => {
      await recordActivity(
        {
          orgId,
          projectId: task.projectId,
          taskId,
          userId,
          action: 'TASK_DELETED',
          beforeState: {
            id: task.id,
            title: task.title,
            status: task.status,
          },
        },
        tx,
      );

      await tx.task.delete({ where: { id: taskId } });
    });

    await projectsService.calculateProgress(task.projectId);
  }

  public async getSubtasks(
    orgId: string,
    parentTaskId: string,
  ): Promise<Task[]> {
    await this.assertTaskInOrg(orgId, parentTaskId);

    return prisma.task.findMany({
      where: {
        parentId: parentTaskId,
        project: { orgId },
      },
      orderBy: { createdAt: 'asc' },
      include: {
        assignee: { select: SAFE_USER_SELECT },
        createdBy: { select: SAFE_USER_SELECT },
        _count: {
          select: { comments: true, attachments: true, subtasks: true },
        },
      },
    });
  }

  public async getComments(
    orgId: string,
    taskId: string,
    pagination: PaginationParams,
  ): Promise<PaginatedResult<Comment>> {
    await this.assertTaskInOrg(orgId, taskId);

    const where: Prisma.CommentWhereInput = { taskId };

    const [total, comments] = await Promise.all([
      prisma.comment.count({ where }),
      prisma.comment.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { createdAt: 'asc' },
        include: {
          user: { select: SAFE_USER_SELECT },
        },
      }),
    ]);

    return {
      items: comments,
      pagination: formatPagination(total, pagination.page, pagination.limit),
    };
  }

  public async createComment(
    orgId: string,
    taskId: string,
    userId: string,
    content: string,
  ): Promise<Comment> {
    const task = await this.assertTaskInOrg(orgId, taskId);

    return prisma.$transaction(async (tx) => {
      const comment = await tx.comment.create({
        data: {
          taskId,
          userId,
          content,
        },
        include: {
          user: { select: SAFE_USER_SELECT },
        },
      });

      await recordActivity(
        {
          orgId,
          projectId: task.projectId,
          taskId,
          userId,
          action: 'COMMENT_CREATED',
          afterState: { commentId: comment.id },
        },
        tx,
      );

      return comment;
    });
  }

  public async updateComment(
    orgId: string,
    commentId: string,
    userId: string,
    content: string,
  ): Promise<Comment> {
    const comment = await prisma.comment.findFirst({
      where: {
        id: commentId,
        task: { project: { orgId } },
      },
      include: {
        task: { select: { projectId: true } },
      },
    });

    if (!comment) {
      throw ApiError.notFound('Comment not found in this organization');
    }

    if (comment.userId !== userId) {
      throw ApiError.forbidden('Only the comment author can edit this comment');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.comment.update({
        where: { id: commentId },
        data: { content },
        include: { user: { select: SAFE_USER_SELECT } },
      });

      await recordActivity(
        {
          orgId,
          projectId: comment.task.projectId,
          taskId: comment.taskId,
          userId,
          action: 'COMMENT_UPDATED',
          beforeState: { content: comment.content },
          afterState: { content: updated.content },
        },
        tx,
      );

      return updated;
    });
  }

  public async deleteComment(
    orgId: string,
    commentId: string,
    userId: string,
  ): Promise<void> {
    const comment = await prisma.comment.findFirst({
      where: {
        id: commentId,
        task: { project: { orgId } },
      },
      include: {
        task: { select: { projectId: true } },
      },
    });

    if (!comment) {
      throw ApiError.notFound('Comment not found in this organization');
    }

    if (comment.userId !== userId) {
      const membership = await prisma.orgMember.findUnique({
        where: { orgId_userId: { orgId, userId } },
        select: { role: true },
      });
      if (
        membership?.role !== OrgRole.OWNER &&
        membership?.role !== OrgRole.ADMIN
      ) {
        throw ApiError.forbidden(
          'Only the comment author or an organization admin can delete this comment',
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.comment.delete({ where: { id: commentId } });

      await recordActivity(
        {
          orgId,
          projectId: comment.task.projectId,
          taskId: comment.taskId,
          userId,
          action: 'COMMENT_DELETED',
          beforeState: { commentId },
        },
        tx,
      );
    });
  }

  public async getAttachments(
    orgId: string,
    taskId: string,
  ): Promise<Attachment[]> {
    await this.assertTaskInOrg(orgId, taskId);

    return prisma.attachment.findMany({
      where: { taskId },
      orderBy: { createdAt: 'desc' },
      include: {
        uploadedBy: { select: SAFE_USER_SELECT },
      },
    });
  }

  public async uploadAttachment(
    orgId: string,
    taskId: string,
    userId: string,
    file: Express.Multer.File,
  ): Promise<Attachment> {
    const task = await this.assertTaskInOrg(orgId, taskId);
    const storage = getStorageService();

    const safeName = sanitizeFilename(file.originalname);
    const storagePath = `${orgId}/${taskId}/${Date.now()}-${safeName}`;
    const uploaded = await storage.upload(file, storagePath);

    try {
      return await prisma.$transaction(async (tx) => {
        const attachment = await tx.attachment.create({
          data: {
            taskId,
            uploadedById: userId,
            filename: file.originalname,
            url: uploaded.url,
            mimeType: file.mimetype,
            sizeBytes: file.size,
          },
          include: {
            uploadedBy: { select: SAFE_USER_SELECT },
          },
        });

        await recordActivity(
          {
            orgId,
            projectId: task.projectId,
            taskId,
            userId,
            action: 'ATTACHMENT_UPLOADED',
            afterState: {
              attachmentId: attachment.id,
              filename: attachment.filename,
              sizeBytes: attachment.sizeBytes,
            },
          },
          tx,
        );

        return attachment;
      });
    } catch (err) {
      await storage.delete(uploaded.key).catch(() => undefined);
      throw err;
    }
  }

  public async deleteAttachment(
    orgId: string,
    attachmentId: string,
    userId: string,
  ): Promise<void> {
    const attachment = await prisma.attachment.findFirst({
      where: {
        id: attachmentId,
        task: { project: { orgId } },
      },
      include: {
        task: { select: { projectId: true } },
      },
    });

    if (!attachment) {
      throw ApiError.notFound('Attachment not found in this organization');
    }

    if (attachment.uploadedById !== userId) {
      const membership = await prisma.orgMember.findUnique({
        where: { orgId_userId: { orgId, userId } },
        select: { role: true },
      });
      if (
        membership?.role !== OrgRole.OWNER &&
        membership?.role !== OrgRole.ADMIN
      ) {
        throw ApiError.forbidden(
          'Only the uploader or an organization admin can delete this attachment',
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.attachment.delete({ where: { id: attachmentId } });

      await recordActivity(
        {
          orgId,
          projectId: attachment.task.projectId,
          taskId: attachment.taskId,
          userId,
          action: 'ATTACHMENT_DELETED',
          beforeState: {
            attachmentId,
            filename: attachment.filename,
          },
        },
        tx,
      );
    });

    const storageKey = extractStorageKeyFromUrl(attachment.url);
    await getStorageService()
      .delete(storageKey)
      .catch((err) => {
        logger.warn('Failed to remove attachment object from storage', {
          attachmentId,
          storageKey,
          error: err,
        });
      });
  }

  public async markOverdueTasks(): Promise<number> {
    const now = new Date();
    const overdueTasks = await prisma.task.findMany({
      where: {
        dueDate: { lt: now },
        status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
        isOverdue: false,
      },
      include: {
        project: { select: { id: true, orgId: true } },
      },
    });

    if (overdueTasks.length === 0) {
      return 0;
    }

    const taskIds = overdueTasks.map((t) => t.id);

    await prisma.$transaction(async (tx) => {
      await tx.task.updateMany({
        where: { id: { in: taskIds }, isOverdue: false },
        data: { isOverdue: true },
      });

      await tx.activityLog.createMany({
        data: overdueTasks.map((task) => ({
          orgId: task.project.orgId,
          projectId: task.project.id,
          taskId: task.id,
          userId: task.assigneeId ?? task.createdById,
          action: 'TASK_OVERDUE',
          afterState: { isOverdue: true, dueDate: task.dueDate },
        })),
      });
    });

    for (const task of overdueTasks) {
      const recipientId = task.assigneeId ?? task.createdById;
      await this.queueNotificationJob({
        userId: recipientId,
        orgId: task.project.orgId,
        type: 'TASK_OVERDUE',
        title: 'Task overdue',
        message: `Task "${task.title}" has passed its due date`,
        metadata: { projectId: task.projectId, taskId: task.id },
      });
    }

    return overdueTasks.length;
  }
}

export const tasksService = new TasksService();
export default tasksService;
