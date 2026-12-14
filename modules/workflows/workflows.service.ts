import { Prisma, WorkflowRule } from '@prisma/client';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import {
  PaginationMeta,
  PaginationParams,
  formatPagination,
} from '../../utils/pagination';

export interface WorkflowConditionInput {
  field: string;
  operator: 'equals' | 'not_equals' | 'greater_than' | 'less_than' | 'contains';
  value: string | number;
}

export type WorkflowActionInput =
  | {
      type: 'SEND_EMAIL';
      template: string;
      to: 'assignee' | 'manager' | 'all_members';
    }
  | {
      type: 'SEND_NOTIFICATION';
      title: string;
      message: string;
      to: 'assignee' | 'manager' | 'all_members';
    }
  | { type: 'UPDATE_TASK_STATUS'; status: string }
  | { type: 'UPDATE_PROJECT_STATUS'; status: string };

export interface CreateWorkflowInput {
  name: string;
  projectId?: string | null;
  triggerEvent: string;
  conditions?: WorkflowConditionInput[];
  actions: WorkflowActionInput[];
  isActive?: boolean;
}

export interface UpdateWorkflowInput {
  name?: string;
  projectId?: string | null;
  triggerEvent?: string;
  conditions?: WorkflowConditionInput[];
  actions?: WorkflowActionInput[];
  isActive?: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

export class WorkflowsService {
  public async getWorkflowRules(
    orgId: string,
    pagination: PaginationParams,
    projectId?: string,
  ): Promise<PaginatedResult<WorkflowRule>> {
    const where: Prisma.WorkflowRuleWhereInput = {
      orgId,
      ...(projectId ? { projectId } : {}),
    };

    const [total, items] = await Promise.all([
      prisma.workflowRule.count({ where }),
      prisma.workflowRule.findMany({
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

  public async getWorkflowRule(
    orgId: string,
    ruleId: string,
  ): Promise<WorkflowRule> {
    const rule = await prisma.workflowRule.findFirst({
      where: { id: ruleId, orgId },
    });
    if (!rule) {
      throw ApiError.notFound('Workflow rule not found in this organization');
    }
    return rule;
  }

  public async createWorkflowRule(
    orgId: string,
    userId: string,
    input: CreateWorkflowInput,
  ): Promise<WorkflowRule> {
    if (input.projectId) {
      const project = await prisma.project.findFirst({
        where: { id: input.projectId, orgId },
        select: { id: true },
      });
      if (!project) {
        throw ApiError.notFound('Project not found in this organization');
      }
    }

    return prisma.workflowRule.create({
      data: {
        orgId,
        projectId: input.projectId ?? null,
        name: input.name,
        triggerEvent: input.triggerEvent,
        conditions: (input.conditions ?? []) as unknown as Prisma.InputJsonValue,
        actions: input.actions as unknown as Prisma.InputJsonValue,
        isActive: input.isActive ?? true,
        createdById: userId,
      },
    });
  }

  public async updateWorkflowRule(
    orgId: string,
    ruleId: string,
    input: UpdateWorkflowInput,
  ): Promise<WorkflowRule> {
    await this.getWorkflowRule(orgId, ruleId);

    if (input.projectId) {
      const project = await prisma.project.findFirst({
        where: { id: input.projectId, orgId },
        select: { id: true },
      });
      if (!project) {
        throw ApiError.notFound('Project not found in this organization');
      }
    }

    return prisma.workflowRule.update({
      where: { id: ruleId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
        ...(input.triggerEvent !== undefined
          ? { triggerEvent: input.triggerEvent }
          : {}),
        ...(input.conditions !== undefined
          ? { conditions: input.conditions as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.actions !== undefined
          ? { actions: input.actions as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
  }

  public async deleteWorkflowRule(
    orgId: string,
    ruleId: string,
  ): Promise<void> {
    await this.getWorkflowRule(orgId, ruleId);
    await prisma.workflowRule.delete({
      where: { id: ruleId },
    });
  }
}

export const workflowsService = new WorkflowsService();
export default workflowsService;
