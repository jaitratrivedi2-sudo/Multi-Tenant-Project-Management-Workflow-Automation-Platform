import { AuditLog, Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import {
  PaginationMeta,
  PaginationParams,
  formatPagination,
} from '../../utils/pagination';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
} as const;

export interface AuditLogFilterInput {
  userId?: string;
  action?: string;
  resourceType?: string;
  dateFrom?: Date;
  dateTo?: Date;
  search?: string;
}

export interface AuditLogWithUser extends AuditLog {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  };
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

export class AuditLogsService {
  public async getAuditLogs(
    orgId: string,
    filters: AuditLogFilterInput,
    pagination: PaginationParams,
  ): Promise<PaginatedResult<AuditLogWithUser>> {
    const createdAtFilter: Prisma.DateTimeFilter = {};
    if (filters.dateFrom) {
      createdAtFilter.gte = filters.dateFrom;
    }
    if (filters.dateTo) {
      createdAtFilter.lte = filters.dateTo;
    }

    const where: Prisma.AuditLogWhereInput = {
      orgId,
      ...(filters.userId ? { userId: filters.userId } : {}),
      ...(filters.action
        ? { action: { contains: filters.action, mode: 'insensitive' } }
        : {}),
      ...(filters.resourceType
        ? {
            resourceType: {
              equals: filters.resourceType,
              mode: 'insensitive',
            },
          }
        : {}),
      ...(filters.dateFrom || filters.dateTo
        ? { createdAt: createdAtFilter }
        : {}),
      ...(filters.search
        ? {
            OR: [
              { action: { contains: filters.search, mode: 'insensitive' } },
              {
                resourceType: {
                  contains: filters.search,
                  mode: 'insensitive',
                },
              },
              {
                resourceId: { contains: filters.search, mode: 'insensitive' },
              },
              {
                user: {
                  OR: [
                    { email: { contains: filters.search, mode: 'insensitive' } },
                    {
                      firstName: {
                        contains: filters.search,
                        mode: 'insensitive',
                      },
                    },
                    {
                      lastName: {
                        contains: filters.search,
                        mode: 'insensitive',
                      },
                    },
                  ],
                },
              },
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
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
      items,
      pagination: formatPagination(total, pagination.page, pagination.limit),
    };
  }

  public async getAuditLogById(
    orgId: string,
    auditLogId: string,
  ): Promise<AuditLogWithUser> {
    const entry = await prisma.auditLog.findFirst({
      where: { id: auditLogId, orgId },
      include: {
        user: { select: SAFE_USER_SELECT },
      },
    });

    if (!entry) {
      throw ApiError.notFound('Audit log entry not found in this organization');
    }

    return entry;
  }
}

export const auditLogsService = new AuditLogsService();
export default auditLogsService;
