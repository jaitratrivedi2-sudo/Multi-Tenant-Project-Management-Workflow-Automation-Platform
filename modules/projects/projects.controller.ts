import { Request, Response } from 'express';
import { projectsService } from './projects.service';
import {
  AddProjectMemberSchema,
  CreateMilestoneSchema,
  CreateProjectSchema,
  ProjectFilterSchema,
  UpdateMilestoneSchema,
  UpdateProjectSchema,
} from './projects.types';
import { ApiError } from '../../utils/ApiError';
import { ApiResponse } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { parsePaginationParams } from '../../utils/pagination';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(value: string, name: string): string {
  if (!UUID_REGEX.test(value)) {
    throw ApiError.badRequest(`Invalid ${name} UUID format`);
  }
  return value;
}

export class ProjectsController {
  public getProjects = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const filters = ProjectFilterSchema.parse(req.query);
    const pagination = parsePaginationParams(
      req.query as Record<string, unknown>,
    );
    const result = await projectsService.getProjects(
      req.orgId,
      filters,
      pagination,
    );
    res
      .status(200)
      .json(
        ApiResponse.success(
          result.items,
          'Projects retrieved successfully',
          result.pagination,
        ),
      );
  });

  public getProject = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const projectId = assertUuid(req.params.projectId, 'projectId');
    const project = await projectsService.getProject(req.orgId, projectId);
    res
      .status(200)
      .json(ApiResponse.success(project, 'Project retrieved successfully'));
  });

  public createProject = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const input = CreateProjectSchema.parse(req.body);
    const project = await projectsService.createProject(
      req.orgId,
      input,
      req.user.userId,
    );
    res
      .status(201)
      .json(ApiResponse.success(project, 'Project created successfully'));
  });

  public updateProject = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const projectId = assertUuid(req.params.projectId, 'projectId');
    const input = UpdateProjectSchema.parse(req.body);
    const project = await projectsService.updateProject(
      req.orgId,
      projectId,
      input,
      req.user.userId,
    );
    res
      .status(200)
      .json(ApiResponse.success(project, 'Project updated successfully'));
  });

  public archiveProject = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const projectId = assertUuid(req.params.projectId, 'projectId');
    const project = await projectsService.archiveProject(
      req.orgId,
      projectId,
      req.user.userId,
    );
    res
      .status(200)
      .json(ApiResponse.success(project, 'Project archived successfully'));
  });

  public deleteProject = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const projectId = assertUuid(req.params.projectId, 'projectId');
    const force = req.query.force === 'true';
    await projectsService.deleteProject(
      req.orgId,
      projectId,
      req.user.userId,
      force,
    );
    res
      .status(200)
      .json(ApiResponse.success(null, 'Project deleted successfully'));
  });

  public getProjectMembers = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }
      const projectId = assertUuid(req.params.projectId, 'projectId');
      const members = await projectsService.getProjectMembers(
        req.orgId,
        projectId,
      );
      res
        .status(200)
        .json(
          ApiResponse.success(
            members,
            'Project members retrieved successfully',
          ),
        );
    },
  );

  public addProjectMember = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.user || !req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }
      const projectId = assertUuid(req.params.projectId, 'projectId');
      const input = AddProjectMemberSchema.parse(req.body);
      const member = await projectsService.addProjectMember(
        req.orgId,
        projectId,
        input.userId,
        input.role,
        req.user.userId,
      );
      res
        .status(201)
        .json(
          ApiResponse.success(member, 'Project member added successfully'),
        );
    },
  );

  public removeProjectMember = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.user || !req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }
      const projectId = assertUuid(req.params.projectId, 'projectId');
      const userId = assertUuid(req.params.userId, 'userId');
      await projectsService.removeProjectMember(
        req.orgId,
        projectId,
        userId,
        req.user.userId,
      );
      res
        .status(200)
        .json(ApiResponse.success(null, 'Project member removed successfully'));
    },
  );

  public getMilestones = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const projectId = assertUuid(req.params.projectId, 'projectId');
    const milestones = await projectsService.getMilestones(
      req.orgId,
      projectId,
    );
    res
      .status(200)
      .json(
        ApiResponse.success(milestones, 'Milestones retrieved successfully'),
      );
  });

  public createMilestone = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const projectId = assertUuid(req.params.projectId, 'projectId');
    const input = CreateMilestoneSchema.parse(req.body);
    const milestone = await projectsService.createMilestone(
      req.orgId,
      projectId,
      input,
      req.user.userId,
    );
    res
      .status(201)
      .json(ApiResponse.success(milestone, 'Milestone created successfully'));
  });

  public updateMilestone = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const projectId = assertUuid(req.params.projectId, 'projectId');
    const milestoneId = assertUuid(req.params.milestoneId, 'milestoneId');
    const input = UpdateMilestoneSchema.parse(req.body);
    const milestone = await projectsService.updateMilestone(
      req.orgId,
      projectId,
      milestoneId,
      input,
      req.user.userId,
    );
    res
      .status(200)
      .json(ApiResponse.success(milestone, 'Milestone updated successfully'));
  });

  public deleteMilestone = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const projectId = assertUuid(req.params.projectId, 'projectId');
    const milestoneId = assertUuid(req.params.milestoneId, 'milestoneId');
    await projectsService.deleteMilestone(
      req.orgId,
      projectId,
      milestoneId,
      req.user.userId,
    );
    res
      .status(200)
      .json(ApiResponse.success(null, 'Milestone deleted successfully'));
  });

  public getProjectActivity = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }
      const projectId = assertUuid(req.params.projectId, 'projectId');
      const pagination = parsePaginationParams(
        req.query as Record<string, unknown>,
      );
      const result = await projectsService.getProjectActivity(
        req.orgId,
        projectId,
        pagination,
      );
      res
        .status(200)
        .json(
          ApiResponse.success(
            result.items,
            'Project activity retrieved successfully',
            result.pagination,
          ),
        );
    },
  );
}

export const projectsController = new ProjectsController();
export default projectsController;
