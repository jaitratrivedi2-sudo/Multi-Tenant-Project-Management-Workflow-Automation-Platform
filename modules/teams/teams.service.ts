import { OrgRole, Prisma, Team, TeamMember, TeamRole } from '@prisma/client';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import {
  PaginationMeta,
  PaginationParams,
  formatPagination,
} from '../../utils/pagination';
import { CreateTeamInput, UpdateTeamInput } from './teams.types';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  isActive: true,
} as const;

export interface TeamWithMembers extends Team {
  members: Array<
    TeamMember & {
      user: {
        id: string;
        email: string;
        firstName: string;
        lastName: string;
        avatarUrl: string | null;
        isActive: boolean;
      };
    }
  >;
  _count?: {
    members: number;
  };
}

export interface PaginatedTeamsResult {
  items: TeamWithMembers[];
  pagination: PaginationMeta;
}

export class TeamsService {
  private async assertManageTeamPermission(
    orgId: string,
    teamId: string,
    requesterId: string,
  ): Promise<Team> {
    const team = await prisma.team.findFirst({
      where: { id: teamId, orgId },
    });

    if (!team) {
      throw ApiError.notFound('Team not found in this organization');
    }

    const [orgMembership, teamMembership] = await Promise.all([
      prisma.orgMember.findUnique({
        where: { orgId_userId: { orgId, userId: requesterId } },
        select: { role: true },
      }),
      prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId, userId: requesterId } },
        select: { role: true },
      }),
    ]);

    const isOrgAdmin =
      orgMembership?.role === OrgRole.OWNER ||
      orgMembership?.role === OrgRole.ADMIN;
    const isTeamLead = teamMembership?.role === TeamRole.LEAD;

    if (!isOrgAdmin && !isTeamLead) {
      throw ApiError.forbidden(
        'Only organization owners, admins, or team leads can modify this team',
      );
    }

    return team;
  }

  public async getTeams(
    orgId: string,
    pagination: PaginationParams,
  ): Promise<PaginatedTeamsResult> {
    const where: Prisma.TeamWhereInput = { orgId };

    const [total, teams] = await Promise.all([
      prisma.team.count({ where }),
      prisma.team.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: { createdAt: 'desc' },
        include: {
          members: {
            include: { user: { select: SAFE_USER_SELECT } },
          },
          _count: { select: { members: true } },
        },
      }),
    ]);

    return {
      items: teams,
      pagination: formatPagination(total, pagination.page, pagination.limit),
    };
  }

  public async getTeam(
    orgId: string,
    teamId: string,
  ): Promise<TeamWithMembers> {
    const team = await prisma.team.findFirst({
      where: { id: teamId, orgId },
      include: {
        members: {
          include: { user: { select: SAFE_USER_SELECT } },
        },
        _count: { select: { members: true } },
      },
    });

    if (!team) {
      throw ApiError.notFound('Team not found in this organization');
    }

    return team;
  }

  public async createTeam(
    orgId: string,
    data: CreateTeamInput,
    createdById: string,
  ): Promise<TeamWithMembers> {
    const duplicate = await prisma.team.findFirst({
      where: {
        orgId,
        name: { equals: data.name, mode: 'insensitive' },
      },
      select: { id: true },
    });

    if (duplicate) {
      throw ApiError.conflict(
        'A team with this name already exists in the organization',
      );
    }

    return prisma.team.create({
      data: {
        orgId,
        name: data.name,
        description: data.description ?? null,
        createdById,
      },
      include: {
        members: {
          include: { user: { select: SAFE_USER_SELECT } },
        },
        _count: { select: { members: true } },
      },
    });
  }

  public async updateTeam(
    orgId: string,
    teamId: string,
    data: UpdateTeamInput,
    requesterId: string,
  ): Promise<TeamWithMembers> {
    await this.assertManageTeamPermission(orgId, teamId, requesterId);

    if (data.name !== undefined) {
      const duplicate = await prisma.team.findFirst({
        where: {
          orgId,
          id: { not: teamId },
          name: { equals: data.name, mode: 'insensitive' },
        },
        select: { id: true },
      });

      if (duplicate) {
        throw ApiError.conflict(
          'A team with this name already exists in the organization',
        );
      }
    }

    return prisma.team.update({
      where: { id: teamId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
      },
      include: {
        members: {
          include: { user: { select: SAFE_USER_SELECT } },
        },
        _count: { select: { members: true } },
      },
    });
  }

  public async deleteTeam(
    orgId: string,
    teamId: string,
    requesterId: string,
  ): Promise<void> {
    await this.assertManageTeamPermission(orgId, teamId, requesterId);

    await prisma.team.deleteMany({
      where: { id: teamId, orgId },
    });
  }

  public async addMember(
    orgId: string,
    teamId: string,
    userId: string,
    role: TeamRole,
  ): Promise<TeamMember> {
    const team = await prisma.team.findFirst({
      where: { id: teamId, orgId },
      select: { id: true },
    });

    if (!team) {
      throw ApiError.notFound('Team not found in this organization');
    }

    // Tenant isolation: ensure target user is a member of the same organization
    const orgMembership = await prisma.orgMember.findUnique({
      where: { orgId_userId: { orgId, userId } },
      select: { id: true },
    });

    if (!orgMembership) {
      throw ApiError.badRequest(
        'User must be a member of the organization before joining a team',
      );
    }

    const existingTeamMember = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId } },
      select: { id: true },
    });

    if (existingTeamMember) {
      throw ApiError.conflict('User is already a member of this team');
    }

    return prisma.teamMember.create({
      data: {
        teamId,
        userId,
        role,
      },
      include: {
        user: { select: SAFE_USER_SELECT },
      },
    });
  }

  public async removeMember(
    orgId: string,
    teamId: string,
    userId: string,
  ): Promise<void> {
    const team = await prisma.team.findFirst({
      where: { id: teamId, orgId },
      select: { id: true },
    });

    if (!team) {
      throw ApiError.notFound('Team not found in this organization');
    }

    const deleted = await prisma.teamMember.deleteMany({
      where: { teamId, userId },
    });

    if (deleted.count === 0) {
      throw ApiError.notFound('Team member not found');
    }
  }
}

export const teamsService = new TeamsService();
export default teamsService;
