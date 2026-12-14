import { Request, Response } from 'express';
import { tasksService } from './tasks.service';
import {
  BulkUpdateTasksSchema,
  CreateCommentSchema,
  CreateTaskSchema,
  TaskFilterSchema,
  UpdateTaskSchema,
} from './tasks.types';
import { ApiError } from '../../utils/ApiError';
import { ApiResponse } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { parsePaginationParams } from '../../utils/pagination';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(value: string, fieldName: string): string {
  if (!UUID_REGEX.test(value)) {
    throw ApiError.badRequest(`Invalid ${fieldName} UUID format`);
  }
  return value;
}

export class TasksController {
  public getTasks = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const projectId = req.params.projectId
      ? assertUuid(req.params.projectId, 'projectId')
      : undefined;
    const filters = TaskFilterSchema.parse(req.query);
    const pagination = parsePaginationParams(
      req.query as Record<string, unknown>,
    );
    const result = await tasksService.getTasks(
      req.orgId,
      projectId,
      filters,
      pagination,
    );
    res
      .status(200)
      .json(
        ApiResponse.success(
          result.items,
          'Tasks retrieved successfully',
          result.pagination,
        ),
      );
  });

  public getTask = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const taskId = assertUuid(req.params.taskId, 'taskId');
    const task = await tasksService.getTask(req.orgId, taskId);
    res
      .status(200)
      .json(ApiResponse.success(task, 'Task retrieved successfully'));
  });

  public createTask = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const projectId = assertUuid(req.params.projectId, 'projectId');
    const input = CreateTaskSchema.parse(req.body);
    const task = await tasksService.createTask(
      req.orgId,
      projectId,
      input,
      req.user.userId,
    );
    res
      .status(201)
      .json(ApiResponse.success(task, 'Task created successfully'));
  });

  public updateTask = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const taskId = assertUuid(req.params.taskId, 'taskId');
    const input = UpdateTaskSchema.parse(req.body);
    const task = await tasksService.updateTask(
      req.orgId,
      taskId,
      input,
      req.user.userId,
    );
    res
      .status(200)
      .json(ApiResponse.success(task, 'Task updated successfully'));
  });

  public bulkUpdateTasks = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const input = BulkUpdateTasksSchema.parse(req.body);
    const tasks = await tasksService.bulkUpdateTasks(
      req.orgId,
      input,
      req.user.userId,
    );
    res
      .status(200)
      .json(ApiResponse.success(tasks, 'Tasks updated successfully'));
  });

  public deleteTask = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const taskId = assertUuid(req.params.taskId, 'taskId');
    await tasksService.deleteTask(req.orgId, taskId, req.user.userId);
    res
      .status(200)
      .json(ApiResponse.success(null, 'Task deleted successfully'));
  });

  public getSubtasks = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const taskId = assertUuid(req.params.taskId, 'taskId');
    const subtasks = await tasksService.getSubtasks(req.orgId, taskId);
    res
      .status(200)
      .json(ApiResponse.success(subtasks, 'Subtasks retrieved successfully'));
  });

  public getComments = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const taskId = assertUuid(req.params.taskId, 'taskId');
    const pagination = parsePaginationParams(
      req.query as Record<string, unknown>,
    );
    const result = await tasksService.getComments(
      req.orgId,
      taskId,
      pagination,
    );
    res
      .status(200)
      .json(
        ApiResponse.success(
          result.items,
          'Comments retrieved successfully',
          result.pagination,
        ),
      );
  });

  public createComment = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const taskId = assertUuid(req.params.taskId, 'taskId');
    const input = CreateCommentSchema.parse(req.body);
    const comment = await tasksService.createComment(
      req.orgId,
      taskId,
      req.user.userId,
      input.content,
    );
    res
      .status(201)
      .json(ApiResponse.success(comment, 'Comment added successfully'));
  });

  public updateComment = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    assertUuid(req.params.taskId, 'taskId');
    const commentId = assertUuid(req.params.commentId, 'commentId');
    const input = CreateCommentSchema.parse(req.body);
    const comment = await tasksService.updateComment(
      req.orgId,
      commentId,
      req.user.userId,
      input.content,
    );
    res
      .status(200)
      .json(ApiResponse.success(comment, 'Comment updated successfully'));
  });

  public deleteComment = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    assertUuid(req.params.taskId, 'taskId');
    const commentId = assertUuid(req.params.commentId, 'commentId');
    await tasksService.deleteComment(req.orgId, commentId, req.user.userId);
    res
      .status(200)
      .json(ApiResponse.success(null, 'Comment deleted successfully'));
  });

  public getAttachments = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const taskId = assertUuid(req.params.taskId, 'taskId');
    const attachments = await tasksService.getAttachments(req.orgId, taskId);
    res
      .status(200)
      .json(
        ApiResponse.success(attachments, 'Attachments retrieved successfully'),
      );
  });

  public uploadAttachment = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.user || !req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }
      const taskId = assertUuid(req.params.taskId, 'taskId');
      if (!req.file) {
        throw ApiError.badRequest('File upload is required (field name: file)');
      }
      const attachment = await tasksService.uploadAttachment(
        req.orgId,
        taskId,
        req.user.userId,
        req.file,
      );
      res
        .status(201)
        .json(
          ApiResponse.success(attachment, 'Attachment uploaded successfully'),
        );
    },
  );

  public deleteAttachment = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.user || !req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }
      assertUuid(req.params.taskId, 'taskId');
      const attachmentId = assertUuid(req.params.attachmentId, 'attachmentId');
      await tasksService.deleteAttachment(
        req.orgId,
        attachmentId,
        req.user.userId,
      );
      res
        .status(200)
        .json(ApiResponse.success(null, 'Attachment deleted successfully'));
    },
  );
}

export const tasksController = new TasksController();
export default tasksController;
