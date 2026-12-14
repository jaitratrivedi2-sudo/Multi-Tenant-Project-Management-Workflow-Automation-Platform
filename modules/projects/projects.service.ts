import {
  ActivityLog,
  Milestone,
  OrgRole,
  Prisma,
  Project,
  ProjectMember,
  ProjectMemberRole,
  ProjectStatus,
  Priority,
  TaskStatus,
} from '@prisma/client';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import { recordActivity } from '../../utils/activity';
import {
  PaginationMeta,
  PaginationParams,
  formatPagination,
} from '../../utils/pagination';
import {
  CreateMilestoneInput,
  CreateProjectInput,
  ProjectFilterInput,
  UpdateMilestoneInput,
  UpdateProjectInput,
} from './projects.types';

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

export class ProjectsService {
  private async assertProjectInOrg(
    orgId: string,
    projectId: string,
  ): Promise<Project> {
    const project = await prisma.project.findFirst({
      where: { id: projectId, orgId },
    });

    if (!project) {
      throw ApiError.notFound('Project not found in this organization');
    }

    return project;
  }

  private async assertCanManageProject(
    orgId: string,
    projectId: string,
    userId: string,
  ): Promise<Project> {
    const project = await this.assertProjectInOrg(orgId, projectId);

    if (project.managerId === userId) {
      return project;
    }

    const [orgMember, projectMember] = await Promise.all([
      prisma.orgMember.findUnique({
        where: { orgId_userId: { orgId, userId } },
        select: { role: true },
      }),
      prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId } },
        select: { role: true },
      }),
    ]);

    const isOrgAdmin =
      orgMember?.role === OrgRole.OWNER || orgMember?.role === OrgRole.ADMIN;
    const isProjectManager = projectMember?.role === ProjectMemberRole.MANAGER;

    if (!isOrgAdmin && !isProjectManager) {
      throw ApiError.forbidden(
        'Only project managers or organization admins/owners can perform this action',
      );
    }

    return project;
  }

  public async getProjects(
    orgId: string,
    filters: ProjectFilterInput,
    pagination: PaginationParams,
  ): Promise<PaginatedResult<Project>> {
    const where: Prisma.ProjectWhereInput = {
      orgId,
      ...(filters.status !== undefined ? { status: filters.status } : {}),
      ...(filters.priority !== undefined ? { priority: filters.priority } : {}),
      ...(filters.isArchived !== undefined
        ? { isArchived: filters.isArchived }
        : {}),
      ...(filters.search
        ? {
            OR: [
              { name: { contains: filters.search, mode: 'insensitive' } },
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

    const [total, projects] = await Promise.all([
      prisma.project.count({ where }),
      prisma.project.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { createdAt: 'desc' },
        include: {
          manager: { select: SAFE_USER_SELECT },
          _count: {
            select: {
              tasks: true,
              milestones: true,
              members: true,
            },
          },
        },
      }),
    ]);

    return {
      items: projects,
      pagination: formatPagination(total, pagination.page, pagination.limit),
    };
  }

  public async getProject(orgId: string, projectId: string): Promise<Project> {
    const project = await prisma.project.findFirst({
      where: { id: projectId, orgId },
      include: {
        manager: { select: SAFE_USER_SELECT },
        members: {
          orderBy: { joinedAt: 'asc' },
          include: { user: { select: SAFE_USER_SELECT } },
        },
        milestones: {
          orderBy: { dueDate: 'asc' },
          include: {
            _count: { select: { tasks: true } },
          },
        },
        _count: {
          select: {
            tasks: true,
            milestones: true,
            members: true,
          },
        },
      },
    });

    if (!project) {
      throw ApiError.notFound('Project not found in this organization');
    }

    return project;
  }

  public async createProject(
    orgId: string,
    data: CreateProjectInput,
    creatorId: string,
  ): Promise<Project> {
    const managerId = data.managerId ?? creatorId;

    if (managerId !== creatorId) {
      const managerMembership = await prisma.orgMember.findUnique({
        where: { orgId_userId: { orgId, userId: managerId } },
        select: { id: true },
      });

      if (!managerMembership) {
        throw ApiError.badRequest(
          'Assigned project manager must be a member of the organization',
        );
      }
    }

    return prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          orgId,
          name: data.name,
          description: data.description ?? null,
          status: data.status ?? ProjectStatus.PLANNING,
          priority: data.priority ?? Priority.MEDIUM,
          startDate: data.startDate ?? null,
          endDate: data.endDate ?? null,
          managerId,
        },
        include: {
          manager: { select: SAFE_USER_SELECT },
          _count: { select: { tasks: true, milestones: true, members: true } },
        },
      });

      await tx.projectMember.create({
        data: {
          projectId: project.id,
          userId: creatorId,
          role: ProjectMemberRole.MANAGER,
        },
      });

      if (managerId !== creatorId) {
        await tx.projectMember.create({
          data: {
            projectId: project.id,
            userId: managerId,
            role: ProjectMemberRole.MANAGER,
          },
        });
      }

      await recordActivity(
        {
          orgId,
          projectId: project.id,
          userId: creatorId,
          action: 'PROJECT_CREATED',
          afterState: {
            id: project.id,
            name: project.name,
            status: project.status,
            priority: project.priority,
            managerId: project.managerId,
          },
        },
        tx,
      );

      return project;
    });
  }

  public async updateProject(
    orgId: string,
    projectId: string,
    data: UpdateProjectInput,
    userId: string,
  ): Promise<Project> {
    const existing = await this.assertCanManageProject(
      orgId,
      projectId,
      userId,
    );

    if (data.managerId !== undefined && data.managerId !== existing.managerId) {
      const managerMembership = await prisma.orgMember.findUnique({
        where: { orgId_userId: { orgId, userId: data.managerId } },
        select: { id: true },
      });
      if (!managerMembership) {
        throw ApiError.badRequest(
          'Assigned project manager must be a member of the organization',
        );
      }
    }

    const effectiveStart =
      data.startDate !== undefined ? data.startDate : existing.startDate;
    const effectiveEnd =
      data.endDate !== undefined ? data.endDate : existing.endDate;
    if (effectiveStart && effectiveEnd && effectiveEnd < effectiveStart) {
      throw ApiError.badRequest('endDate must be on or after startDate');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const project = await tx.project.update({
        where: { id: projectId },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.description !== undefined
            ? { description: data.description }
            : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(data.priority !== undefined ? { priority: data.priority } : {}),
          ...(data.startDate !== undefined
            ? { startDate: data.startDate }
            : {}),
          ...(data.endDate !== undefined ? { endDate: data.endDate } : {}),
          ...(data.managerId !== undefined
            ? { managerId: data.managerId }
            : {}),
          ...(data.isArchived !== undefined
            ? { isArchived: data.isArchived }
            : {}),
        },
        include: {
          manager: { select: SAFE_USER_SELECT },
          _count: { select: { tasks: true, milestones: true, members: true } },
        },
      });

      if (data.managerId !== undefined) {
        await tx.projectMember.upsert({
          where: {
            projectId_userId: { projectId, userId: data.managerId },
          },
          update: { role: ProjectMemberRole.MANAGER },
          create: {
            projectId,
            userId: data.managerId,
            role: ProjectMemberRole.MANAGER,
          },
        });
      }

      await recordActivity(
        {
          orgId,
          projectId,
          userId,
          action: 'PROJECT_UPDATED',
          beforeState: {
            name: existing.name,
            status: existing.status,
            priority: existing.priority,
            managerId: existing.managerId,
            isArchived: existing.isArchived,
          },
          afterState: {
            name: project.name,
            status: project.status,
            priority: project.priority,
            managerId: project.managerId,
            isArchived: project.isArchived,
          },
        },
        tx,
      );

      return project;
    });

    return updated;
  }

  public async archiveProject(
    orgId: string,
    projectId: string,
    userId: string,
  ): Promise<Project> {
    const existing = await this.assertCanManageProject(
      orgId,
      projectId,
      userId,
    );

    return prisma.$transaction(async (tx) => {
      const archived = await tx.project.update({
        where: { id: projectId },
        data: { isArchived: true },
        include: {
          manager: { select: SAFE_USER_SELECT },
          _count: { select: { tasks: true, milestones: true, members: true } },
        },
      });

      await recordActivity(
        {
          orgId,
          projectId,
          userId,
          action: 'PROJECT_ARCHIVED',
          beforeState: { isArchived: existing.isArchived },
          afterState: { isArchived: true },
        },
        tx,
      );

      return archived;
    });
  }

  public async deleteProject(
    orgId: string,
    projectId: string,
    userId: string,
    force = false,
  ): Promise<void> {
    await this.assertCanManageProject(orgId, projectId, userId);

    if (!force) {
      const activeTasksCount = await prisma.task.count({
        where: {
          projectId,
          status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
        },
      });

      if (activeTasksCount > 0) {
        throw ApiError.conflict(
          `Project has ${activeTasksCount} active task(s). Complete or cancel tasks, archive the project, or pass force=true to delete.`,
        );
      }
    }

    await prisma.project.deleteMany({
      where: { id: projectId, orgId },
    });
  }

  public async calculateProgress(projectId: string): Promise<number> {
    const [totalTasks, completedTasks] = await Promise.all([
      prisma.task.count({ where: { projectId } }),
      prisma.task.count({ where: { projectId, status: TaskStatus.DONE } }),
    ]);

    const percentage =
      totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);

    await prisma.project.update({
      where: { id: projectId },
      data: { progress: percentage },
    });

    return percentage;
  }

  public async getProjectMembers(
    orgId: string,
    projectId: string,
  ): Promise<ProjectMember[]> {
    await this.assertProjectInOrg(orgId, projectId);

    return prisma.projectMember.findMany({
      where: { projectId },
      orderBy: { joinedAt: 'asc' },
      include: {
        user: { select: SAFE_USER_SELECT },
      },
    });
  }

  public async addProjectMember(
    orgId: string,
    projectId: string,
    userId: string,
    role: ProjectMemberRole,
    requesterId: string,
  ): Promise<ProjectMember> {
    await this.assertCanManageProject(orgId, projectId, requesterId);

    const orgMembership = await prisma.orgMember.findUnique({
      where: { orgId_userId: { orgId, userId } },
      select: { id: true },
    });

    if (!orgMembership) {
      throw ApiError.badRequest(
        'User must be a member of the organization before joining a project',
      );
    }

    const existing = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
      select: { id: true },
    });

    if (existing) {
      throw ApiError.conflict('User is already a member of this project');
    }

    return prisma.$transaction(async (tx) => {
      const member = await tx.projectMember.create({
        data: { projectId, userId, role },
        include: { user: { select: SAFE_USER_SELECT } },
      });

      await recordActivity(
        {
          orgId,
          projectId,
          userId: requesterId,
          action: 'PROJECT_MEMBER_ADDED',
          afterState: { memberUserId: userId, role },
        },
        tx,
      );

      return member;
    });
  }

  public async removeProjectMember(
    orgId: string,
    projectId: string,
    userId: string,
    requesterId: string,
  ): Promise<void> {
    const project = await this.assertCanManageProject(
      orgId,
      projectId,
      requesterId,
    );

    if (project.managerId === userId) {
      throw ApiError.badRequest(
        'Cannot remove the primary project manager. Reassign project manager first.',
      );
    }

    const existing = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
    });

    if (!existing) {
      throw ApiError.notFound('Project member not found');
    }

    await prisma.$transaction(async (tx) => {
      await tx.projectMember.delete({
        where: { projectId_userId: { projectId, userId } },
      });

      await recordActivity(
        {
          orgId,
          projectId,
          userId: requesterId,
          action: 'PROJECT_MEMBER_REMOVED',
          beforeState: { memberUserId: userId, role: existing.role },
        },
        tx,
      );
    });
  }

  public async getMilestones(
    orgId: string,
    projectId: string,
  ): Promise<Milestone[]> {
    await this.assertProjectInOrg(orgId, projectId);

    return prisma.milestone.findMany({
      where: { projectId },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
      include: {
        _count: { select: { tasks: true } },
      },
    });
  }

  public async createMilestone(
    orgId: string,
    projectId: string,
    data: CreateMilestoneInput,
    userId: string,
  ): Promise<Milestone> {
    await this.assertCanManageProject(orgId, projectId, userId);

    return prisma.$transaction(async (tx) => {
      const milestone = await tx.milestone.create({
        data: {
          projectId,
          name: data.name,
          description: data.description ?? null,
          dueDate: data.dueDate,
          ...(data.status ? { status: data.status } : {}),
        },
      });

      await recordActivity(
        {
          orgId,
          projectId,
          userId,
          action: 'MILESTONE_CREATED',
          afterState: {
            id: milestone.id,
            name: milestone.name,
            dueDate: milestone.dueDate,
            status: milestone.status,
          },
        },
        tx,
      );

      return milestone;
    });
  }

  public async updateMilestone(
    orgId: string,
    projectId: string,
    milestoneId: string,
    data: UpdateMilestoneInput,
    userId: string,
  ): Promise<Milestone> {
    await this.assertCanManageProject(orgId, projectId, userId);

    const existing = await prisma.milestone.findFirst({
      where: { id: milestoneId, projectId },
    });

    if (!existing) {
      throw ApiError.notFound('Milestone not found in this project');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.milestone.update({
        where: { id: milestoneId },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.description !== undefined
            ? { description: data.description }
            : {}),
          ...(data.dueDate !== undefined ? { dueDate: data.dueDate } : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
        },
      });

      await recordActivity(
        {
          orgId,
          projectId,
          userId,
          action: 'MILESTONE_UPDATED',
          beforeState: {
            name: existing.name,
            status: existing.status,
            dueDate: existing.dueDate,
          },
          afterState: {
            name: updated.name,
            status: updated.status,
            dueDate: updated.dueDate,
          },
        },
        tx,
      );

      return updated;
    });
  }

  public async deleteMilestone(
    orgId: string,
    projectId: string,
    milestoneId: string,
    userId: string,
  ): Promise<void> {
    await this.assertCanManageProject(orgId, projectId, userId);

    const existing = await prisma.milestone.findFirst({
      where: { id: milestoneId, projectId },
    });

    if (!existing) {
      throw ApiError.notFound('Milestone not found in this project');
    }

    await prisma.$transaction(async (tx) => {
      await tx.milestone.delete({ where: { id: milestoneId } });

      await recordActivity(
        {
          orgId,
          projectId,
          userId,
          action: 'MILESTONE_DELETED',
          beforeState: { id: existing.id, name: existing.name },
        },
        tx,
      );
    });
  }

  public async getProjectActivity(
    orgId: string,
    projectId: string,
    pagination: PaginationParams,
  ): Promise<PaginatedResult<ActivityLog>> {
    await this.assertProjectInOrg(orgId, projectId);

    const where: Prisma.ActivityLogWhereInput = { orgId, projectId };

    const [total, logs] = await Promise.all([
      prisma.activityLog.count({ where }),
      prisma.activityLog.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: SAFE_USER_SELECT },
        },
      }),
    ]);

    return {
      items: logs,
      pagination: formatPagination(total, pagination.page, pagination.limit),
    };
  }
}

export const projectsService = new ProjectsService();
export default projectsService;
