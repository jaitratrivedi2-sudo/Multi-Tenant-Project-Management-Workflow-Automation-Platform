import { Request, Response } from 'express';
import { z } from 'zod';
import { ApiError } from '../../utils/ApiError';
import { ApiResponse } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { parsePaginationParams } from '../../utils/pagination';
import { auditLogsService } from './auditLogs.service';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const AuditLogFilterSchema = z.object({
  userId: z.string().uuid().optional(),
  action: z.string().trim().min(1).optional(),
  resourceType: z.string().trim().min(1).optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  search: z.string().trim().min(1).optional(),
});

function assertUuid(value: string, fieldName: string): string {
  if (!UUID_REGEX.test(value)) {
    throw ApiError.badRequest(`Invalid ${fieldName} UUID format`);
  }
  return value;
}

export class AuditLogsController {
  public getAuditLogs = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }

    const filters = AuditLogFilterSchema.parse(req.query);
    if (
      filters.dateFrom &&
      filters.dateTo &&
      filters.dateFrom > filters.dateTo
    ) {
      throw ApiError.badRequest('dateFrom must be before or equal to dateTo');
    }

    const pagination = parsePaginationParams(
      req.query as Record<string, unknown>,
    );

    const result = await auditLogsService.getAuditLogs(
      req.orgId,
      filters,
      pagination,
    );

    res
      .status(200)
      .json(
        ApiResponse.success(
          result.items,
          'Audit logs retrieved successfully',
          result.pagination,
        ),
      );
  });

  public getAuditLogById = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }

    const auditLogId = assertUuid(req.params.id, 'auditLogId');
    const entry = await auditLogsService.getAuditLogById(req.orgId, auditLogId);

    res
      .status(200)
      .json(ApiResponse.success(entry, 'Audit log retrieved successfully'));
  });
}

export const auditLogsController = new AuditLogsController();
export default auditLogsController;
