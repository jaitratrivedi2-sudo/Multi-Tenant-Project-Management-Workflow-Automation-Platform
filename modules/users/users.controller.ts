import { Request, Response } from 'express';
import { z } from 'zod';
import { usersService } from './users.service';
import { ApiError } from '../../utils/ApiError';
import { ApiResponse } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';

const SearchUsersQuerySchema = z.object({
  q: z.string().trim().max(100).default(''),
});

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class UsersController {
  public getUserById = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw ApiError.unauthorized('Authentication is required');
    }

    const { userId } = req.params;
    if (!UUID_REGEX.test(userId)) {
      throw ApiError.badRequest('Invalid userId UUID format');
    }

    // Scope lookup to current tenant unless looking up self or acting as platform admin
    const scopedOrgId =
      req.user.isPlatformAdmin || req.user.userId === userId
        ? undefined
        : req.orgId;

    if (!scopedOrgId && !req.user.isPlatformAdmin && req.user.userId !== userId) {
      throw ApiError.badRequest('Organization context is required');
    }

    const user = await usersService.getUserById(userId, scopedOrgId);
    res
      .status(200)
      .json(ApiResponse.success(user, 'User retrieved successfully'));
  });

  public searchUsers = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }

    const { q } = SearchUsersQuerySchema.parse(req.query);
    const users = await usersService.searchUsers(req.orgId, q);
    res
      .status(200)
      .json(ApiResponse.success(users, 'Users retrieved successfully'));
  });

  public getPlatformStats = asyncHandler(
    async (_req: Request, res: Response) => {
      const stats = await usersService.getPlatformStats();
      res
        .status(200)
        .json(
          ApiResponse.success(
            stats,
            'Platform statistics retrieved successfully',
          ),
        );
    },
  );
}

export const usersController = new UsersController();
export default usersController;
