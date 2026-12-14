import { Request, Response } from 'express';
import { z } from 'zod';
import { ApiError } from '../../utils/ApiError';
import { ApiResponse } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { analyticsService } from './analytics.service';

const DateRangeQuerySchema = z.object({
  projectId: z.string().uuid().optional(),
  startDate: z.string().trim().min(1).optional(),
  endDate: z.string().trim().min(1).optional(),
  weeks: z.coerce.number().int().min(1).max(52).optional(),
});

const ReportRequestSchema = z.object({
  reportType: z.enum([
    'project_health',
    'workload',
    'productivity',
    'cycle_time',
  ]),
  format: z.enum(['csv', 'json']),
  filters: z.record(z.unknown()).optional(),
});

export class AnalyticsController {
  public getOverviewStats = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }

      const stats = await analyticsService.getOverviewStats(req.orgId);
      res
        .status(200)
        .json(
          ApiResponse.success(stats, 'Overview analytics retrieved successfully'),
        );
    },
  );

  public getProjectHealth = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }

      const query = DateRangeQuerySchema.parse(req.query);
      const data = await analyticsService.getProjectHealth(
        req.orgId,
        query.projectId,
        {
          startDate: query.startDate,
          endDate: query.endDate,
        },
      );

      res
        .status(200)
        .json(ApiResponse.success(data, 'Project health retrieved successfully'));
    },
  );

  public getWorkload = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }

    const query = DateRangeQuerySchema.parse(req.query);
    const rawMembers = req.query.teamMemberIds;
    const teamMemberIds =
      typeof rawMembers === 'string'
        ? rawMembers
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean)
        : Array.isArray(rawMembers)
          ? rawMembers.map(String)
          : undefined;

    const data = await analyticsService.getWorkload(
      req.orgId,
      teamMemberIds,
      {
        startDate: query.startDate,
        endDate: query.endDate,
      },
    );

    res
      .status(200)
      .json(ApiResponse.success(data, 'Workload analytics retrieved successfully'));
  });

  public getCycleTime = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }

    const query = DateRangeQuerySchema.parse(req.query);
    const data = await analyticsService.getCycleTime(
      req.orgId,
      query.projectId,
      {
        startDate: query.startDate,
        endDate: query.endDate,
      },
    );

    res
      .status(200)
      .json(
        ApiResponse.success(data, 'Cycle time analytics retrieved successfully'),
      );
  });

  public getDeliveryPerformance = asyncHandler(
    async (req: Request, res: Response) => {
      if (!req.orgId) {
        throw ApiError.badRequest('Organization context is required');
      }

      const query = DateRangeQuerySchema.parse(req.query);
      const data = await analyticsService.getDeliveryPerformance(
        req.orgId,
        query.projectId,
        query.weeks,
      );

      res
        .status(200)
        .json(
          ApiResponse.success(
            data,
            'Delivery performance retrieved successfully',
          ),
        );
    },
  );

  public generateReport = asyncHandler(async (req: Request, res: Response) => {
    if (!req.orgId) {
      throw ApiError.badRequest('Organization context is required');
    }

    const body = ReportRequestSchema.parse(req.body);
    const report = await analyticsService.generateReport(
      req.orgId,
      body.reportType,
      body.format,
      body.filters,
    );

    res
      .status(200)
      .json(ApiResponse.success(report, 'Analytics report generated successfully'));
  });
}

export const analyticsController = new AnalyticsController();
export default analyticsController;
