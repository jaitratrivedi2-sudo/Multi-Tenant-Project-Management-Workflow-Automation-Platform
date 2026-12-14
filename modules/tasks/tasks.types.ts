import { Priority, TaskStatus } from '@prisma/client';
import { z } from 'zod';

export const CreateTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Task title is required')
    .max(200, 'Task title must not exceed 200 characters'),
  description: z.string().trim().max(10000).nullable().optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(Priority).optional(),
  assigneeId: z.string().uuid('Invalid assigneeId UUID format').nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
  milestoneId: z.string().uuid('Invalid milestoneId UUID format').nullable().optional(),
  parentId: z.string().uuid('Invalid parentId UUID format').nullable().optional(),
});

export const UpdateTaskSchema = CreateTaskSchema.partial().extend({
  version: z
    .number({
      required_error: 'Task version is required for optimistic locking',
      invalid_type_error: 'Task version must be an integer',
    })
    .int('Task version must be an integer')
    .nonnegative('Task version must be non-negative'),
});

const booleanQueryParam = z.preprocess((val) => {
  if (val === 'true' || val === true) return true;
  if (val === 'false' || val === false) return false;
  return val;
}, z.boolean());

export const TaskFilterSchema = z.object({
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(Priority).optional(),
  assigneeId: z.string().uuid('Invalid assigneeId UUID format').optional(),
  search: z.string().trim().max(100).optional(),
  isOverdue: booleanQueryParam.optional(),
  projectId: z.string().uuid('Invalid projectId UUID format').optional(),
});

export const CreateCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Comment content cannot be empty')
    .max(10000, 'Comment content must not exceed 10000 characters'),
});

export const BulkUpdateTasksSchema = z.object({
  taskIds: z
    .array(z.string().uuid('Invalid taskId UUID format'))
    .min(1, 'At least one taskId must be provided')
    .max(100, 'Cannot bulk update more than 100 tasks at once'),
  updates: CreateTaskSchema.partial().refine(
    (val) => Object.keys(val).length > 0,
    { message: 'At least one update field must be provided' },
  ),
});

export type CreateTaskInput = z.infer<typeof CreateTaskSchema>;
export type UpdateTaskInput = z.infer<typeof UpdateTaskSchema>;
export type TaskFilterInput = z.infer<typeof TaskFilterSchema>;
export type CreateCommentInput = z.infer<typeof CreateCommentSchema>;
export type BulkUpdateTasksInput = z.infer<typeof BulkUpdateTasksSchema>;
