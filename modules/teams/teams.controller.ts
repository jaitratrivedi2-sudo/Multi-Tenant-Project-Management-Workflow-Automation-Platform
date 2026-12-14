import { Request, Response } from 'express';
import { teamsService } from './teams.service';
import {
  AddTeamMemberSchema,
  CreateTeamSchema,
  UpdateTeamSchema,
} from './teams.types';
import { ApiError } from '../../utils/ApiError';
import { ApiResponse } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { parsePaginationParams } from '../../utils/pagination';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertValidUuid(value: string, fieldName: string): string {
  if (!UUID_REGEX.test(value)) {
    throw ApiError.badRequest(`Invalid ${fieldName} UUID format`);
  }
  return value;
}

export class TeamsController {
  public getTeams = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const pagination = parsePaginationParams(
      req.query as Record<string, unknown>,
    );
    const result = await teamsService.getTeams(req.orgId, pagination);
    res
      .status(200)
      .json(
        ApiResponse.success(
          result.items,
          'Teams retrieved successfully',
          result.pagination,
        ),
      );
  });

  public getTeam = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const teamId = assertValidUuid(req.params.teamId, 'teamId');
    const team = await teamsService.getTeam(req.orgId, teamId);
    res
      .status(200)
      .json(ApiResponse.success(team, 'Team retrieved successfully'));
  });

  public createTeam = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const input = CreateTeamSchema.parse(req.body);
    const team = await teamsService.createTeam(
      req.orgId,
      input,
      req.user.userId,
    );
    res
      .status(201)
      .json(ApiResponse.success(team, 'Team created successfully'));
  });

  public updateTeam = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const teamId = assertValidUuid(req.params.teamId, 'teamId');
    const input = UpdateTeamSchema.parse(req.body);
    const team = await teamsService.updateTeam(
      req.orgId,
      teamId,
      input,
      req.user.userId,
    );
    res
      .status(200)
      .json(ApiResponse.success(team, 'Team updated successfully'));
  });

  public deleteTeam = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const teamId = assertValidUuid(req.params.teamId, 'teamId');
    await teamsService.deleteTeam(req.orgId, teamId, req.user.userId);
    res
      .status(200)
      .json(ApiResponse.success(null, 'Team deleted successfully'));
  });

  public addMember = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const teamId = assertValidUuid(req.params.teamId, 'teamId');
    const input = AddTeamMemberSchema.parse(req.body);
    const member = await teamsService.addMember(
      req.orgId,
      teamId,
      input.userId,
      input.role,
    );
    res
      .status(201)
      .json(ApiResponse.success(member, 'Team member added successfully'));
  });

  public removeMember = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const teamId = assertValidUuid(req.params.teamId, 'teamId');
    const userId = assertValidUuid(req.params.userId, 'userId');
    await teamsService.removeMember(req.orgId, teamId, userId);
    res
      .status(200)
      .json(ApiResponse.success(null, 'Team member removed successfully'));
  });
}

export const teamsController = new TeamsController();
export default teamsController;
