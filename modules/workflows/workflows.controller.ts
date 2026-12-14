import { Request, Response } from 'express';
import { z } from 'zod';
import { ApiError } from '../../utils/ApiError';
import { ApiResponse } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { parsePaginationParams } from '../../utils/pagination';
import { workflowsService } from './workflows.service';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ConditionSchema = z.object({
  field: z.string().trim().min(1),
  operator: z.enum([
    'equals',
    'not_equals',
    'greater_than',
    'less_than',
    'contains',
  ]),
  value: z.union([z.string(), z.number()]),
});

const ActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SEND_EMAIL'),
    template: z.string().trim().min(1),
    to: z.enum(['assignee', 'manager', 'all_members']),
  }),
  z.object({
    type: z.literal('SEND_NOTIFICATION'),
    title: z.string().trim().min(1),
    message: z.string().trim().min(1),
    to: z.enum(['assignee', 'manager', 'all_members']),
  }),
  z.object({
    type: z.literal('UPDATE_TASK_STATUS'),
    status: z.string().trim().min(1),
  }),
  z.object({
    type: z.literal('UPDATE_PROJECT_STATUS'),
    status: z.string().trim().min(1),
  }),
]);

const CreateWorkflowSchema = z.object({
  name: z.string().trim().min(2).max(120),
  projectId: z.string().uuid().nullable().optional(),
  triggerEvent: z.enum([
    'TASK_OVERDUE',
    'TASK_ASSIGNED',
    'TASK_STATUS_CHANGED',
    'MILESTONE_COMPLETED',
    'TASK_CREATED',
  ]),
  conditions: z.array(ConditionSchema).optional(),
  actions: z.array(ActionSchema).min(1),
  isActive: z.boolean().optional(),
});

const UpdateWorkflowSchema = CreateWorkflowSchema.partial();

function assertUuid(value: string, fieldName: string): string {
  if (!UUID_REGEX.test(value)) {
    throw ApiError.badRequest(`Invalid ${fieldName} UUID format`);
  }
  return value;
}

export class WorkflowsController {
  public getWorkflowRules = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }

      const projectId =
        typeof req.query.projectId === 'string' && req.query.projectId
          ? assertUuid(req.query.projectId, 'projectId')
          : undefined;
      const pagination = parsePaginationParams(
        req.query as Record<string, unknown>,
      );

      const result = await workflowsService.getWorkflowRules(
        req.orgId,
        pagination,
        projectId,
      );

      res
        .status(200)
        .json(
          ApiResponse.success(
            result.items,
            'Workflow rules retrieved successfully',
            result.pagination,
          ),
        );
    },
  );

  public createWorkflowRule = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.user || !req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }

      const input = CreateWorkflowSchema.parse(req.body);
      const rule = await workflowsService.createWorkflowRule(
        req.orgId,
        req.user.userId,
        input,
      );

      res
        .status(201)
        .json(ApiResponse.success(rule, 'Workflow rule created successfully'));
    },
  );

  public updateWorkflowRule = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }

      const ruleId = assertUuid(req.params.ruleId, 'ruleId');
      const input = UpdateWorkflowSchema.parse(req.body);
      const rule = await workflowsService.updateWorkflowRule(
        req.orgId,
        ruleId,
        input,
      );

      res
        .status(200)
        .json(ApiResponse.success(rule, 'Workflow rule updated successfully'));
    },
  );

  public deleteWorkflowRule = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }

      const ruleId = assertUuid(req.params.ruleId, 'ruleId');
      await workflowsService.deleteWorkflowRule(req.orgId, ruleId);

      res
        .status(200)
        .json(ApiResponse.success(null, 'Workflow rule deleted successfully'));
    },
  );
}

export const workflowsController = new WorkflowsController();
export default workflowsController;
