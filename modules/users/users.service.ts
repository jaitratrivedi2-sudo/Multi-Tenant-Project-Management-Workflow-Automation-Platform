import { OrgRole } from '@prisma/client';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import { SafeUser } from '../auth/auth.types';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  phone: true,
  isActive: true,
  emailVerified: true,
  isPlatformAdmin: true,
  createdAt: true,
  updatedAt: true,
} as const;

export interface OrgUserSearchResult extends SafeUser {
  orgRole: OrgRole;
}

export interface PlatformStats {
  totalUsers: number;
  totalOrgs: number;
  totalProjects: number;
}

export class UsersService {
  public async getUserById(
    userId: string,
    orgId?: string,
  ): Promise<SafeUser> {
    const user = await prisma.user.findFirst({
      where: {
        id: userId,
        ...(orgId
          ? {
              orgMemberships: {
                some: { orgId },
              },
            }
          : {}),
      },
      select: SAFE_USER_SELECT,
    });

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    return user;
  }

  public async searchUsers(
    orgId: string,
    query: string,
  ): Promise<OrgUserSearchResult[]> {
    const trimmed = query.trim();

    const memberships = await prisma.orgMember.findMany({
      where: {
        orgId,
        user: {
          isActive: true,
          ...(trimmed
            ? {
                OR: [
                  { firstName: { contains: trimmed, mode: 'insensitive' } },
                  { lastName: { contains: trimmed, mode: 'insensitive' } },
                  { email: { contains: trimmed, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
      },
      take: 25,
      orderBy: { user: { firstName: 'asc' } },
      include: {
        user: {
          select: SAFE_USER_SELECT,
        },
      },
    });

    return memberships.map((membership) => ({
      ...membership.user,
      orgRole: membership.role,
    }));
  }

  public async getPlatformStats(): Promise<PlatformStats> {
    const [totalUsers, totalOrgs, totalProjects] = await Promise.all([
      prisma.user.count(),
      prisma.organization.count(),
      prisma.project.count(),
    ]);

    return {
      totalUsers,
      totalOrgs,
      totalProjects,
    };
  }
}

export const usersService = new UsersService();
export default usersService;
