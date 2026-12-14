import { NextFunction, Request, Response } from 'express';
import { prisma } from '../../config/database';
import { authService } from '../auth/auth.service';
import { orgService } from './organizations.service';
import {
  CreateOrgSchema,
  InviteUserSchema,
  UpdateMemberRoleSchema,
  UpdateOrgSchema,
} from './organizations.types';
import { ApiError } from '../../utils/ApiError';
import { ApiResponse } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { parsePaginationParams } from '../../utils/pagination';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Helper middleware for root organization endpoints (`GET /`, `PATCH /`)
 * that accept either X-Org-Id header or the user's token / primary organization context.
 */
export const resolveOrgContextFromHeaderOrToken = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized('Authentication is required');
    }

    let orgId = req.header('x-org-id')?.trim();

    if (!orgId && req.headers.authorization?.startsWith('Bearer ')) {
      const token = req.headers.authorization.slice(7).trim();
      if (token) {
        const payload = authService.verifyAccessToken(token);
        orgId = payload.orgId;
      }
    }

    if (orgId && !UUID_REGEX.test(orgId)) {
      throw ApiError.badRequest('Invalid organization identifier format');
    }

    const membership = await prisma.orgMember.findFirst({
      where: {
        userId: req.user.userId,
        ...(orgId ? { orgId } : {}),
      },
      orderBy: { joinedAt: 'asc' },
      include: {
        organization: { select: { isActive: true } },
      },
    });

    if (!membership) {
      throw ApiError.forbidden('You are not a member of this organization');
    }

    if (!membership.organization.isActive) {
      throw ApiError.forbidden('This organization is currently inactive');
    }

    req.orgId = membership.orgId;
    req.orgRole = membership.role;
    next();
  },
);

export class OrgController {
  public createOrganization = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.user) {
        throw ApiError.unauthorized('Authentication is required');
      }
      const input = CreateOrgSchema.parse(req.body);
      const org = await orgService.createOrganization(input, req.user.userId);
      res
        .status(201)
        .json(ApiResponse.success(org, 'Organization created successfully'));
    },
  );

  public getMyOrganization = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.user) {
        throw ApiError.unauthorized('Authentication is required');
      }
      const orgId = req.orgId;
      const organization = orgId
        ? await orgService.getOrganization(orgId)
        : await orgService.getPrimaryOrganizationForUser(req.user.userId);

      res
        .status(200)
        .json(
          ApiResponse.success(
            organization,
            'Organization retrieved successfully',
          ),
        );
    },
  );

  public updateOrganization = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.user || !req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }
      const input = UpdateOrgSchema.parse(req.body);
      const updated = await orgService.updateOrganization(
        req.orgId,
        input,
        req.user.userId,
      );
      res
        .status(200)
        .json(
          ApiResponse.success(updated, 'Organization updated successfully'),
        );
    },
  );

  public getMembers = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const pagination = parsePaginationParams(
      req.query as Record<string, unknown>,
    );
    const result = await orgService.getMembers(req.orgId, pagination);
    res
      .status(200)
      .json(
        ApiResponse.success(
          result.items,
          'Organization members retrieved successfully',
          result.pagination,
        ),
      );
  });

  public inviteUser = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const input = InviteUserSchema.parse(req.body);
    const invitation = await orgService.inviteUser(
      req.orgId,
      input.email,
      input.role,
      req.user.userId,
    );
    res
      .status(201)
      .json(ApiResponse.success(invitation, 'Invitation sent successfully'));
  });

  public acceptInvitation = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.user) {
        throw ApiError.unauthorized('Authentication is required');
      }
      const { token } = req.params;
      const member = await orgService.acceptInvitation(token, req.user.userId);
      res
        .status(200)
        .json(
          ApiResponse.success(member, 'Invitation accepted successfully'),
        );
    },
  );

  public removeMember = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }
    const { userId } = req.params;
    await orgService.removeMember(req.orgId, userId, req.user.userId);
    res
      .status(200)
      .json(ApiResponse.success(null, 'Member removed successfully'));
  });

  public updateMemberRole = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.user || !req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }
      const { userId } = req.params;
      const input = UpdateMemberRoleSchema.parse(req.body);
      const updated = await orgService.updateMemberRole(
        req.orgId,
        userId,
        input.role,
        req.user.userId,
      );
      res
        .status(200)
        .json(ApiResponse.success(updated, 'Member role updated successfully'));
    },
  );

  public leaveOrganization = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.user || !req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }
      await orgService.leaveOrganization(req.orgId, req.user.userId);
      res
        .status(200)
        .json(ApiResponse.success(null, 'Left organization successfully'));
    },
  );
}

export const orgController = new OrgController();
export default orgController;
