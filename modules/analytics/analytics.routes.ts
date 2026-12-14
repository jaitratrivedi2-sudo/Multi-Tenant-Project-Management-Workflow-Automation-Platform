import { OrgRole } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../middleware/rbac';
import { tenantIsolation } from '../../middleware/tenantIsolation';
import { analyticsController } from './analytics.controller';

const router = Router();

router.get(
  '/organizations/:orgId/analytics/overview',
  authenticate,
  tenantIsolation,
  analyticsController.getOverviewStats,
);

router.get(
  '/organizations/:orgId/analytics/health',
  authenticate,
  tenantIsolation,
  analyticsController.getProjectHealth,
);

router.get(
  '/organizations/:orgId/analytics/workload',
  authenticate,
  tenantIsolation,
  analyticsController.getWorkload,
);

router.get(
  '/organizations/:orgId/analytics/cycle-time',
  authenticate,
  tenantIsolation,
  analyticsController.getCycleTime,
);

router.get(
  '/organizations/:orgId/analytics/delivery',
  authenticate,
  tenantIsolation,
  analyticsController.getDeliveryPerformance,
);

router.post(
  '/organizations/:orgId/analytics/reports',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN),
  analyticsController.generateReport,
);

// Header-scoped convenience aliases (using X-Org-Id)
router.get(
  '/analytics/overview',
  authenticate,
  tenantIsolation,
  analyticsController.getOverviewStats,
);

router.get(
  '/analytics/health',
  authenticate,
  tenantIsolation,
  analyticsController.getProjectHealth,
);

router.get(
  '/analytics/workload',
  authenticate,
  tenantIsolation,
  analyticsController.getWorkload,
);

router.get(
  '/analytics/cycle-time',
  authenticate,
  tenantIsolation,
  analyticsController.getCycleTime,
);

router.get(
  '/analytics/delivery',
  authenticate,
  tenantIsolation,
  analyticsController.getDeliveryPerformance,
);

router.post(
  '/analytics/reports',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN),
  analyticsController.generateReport,
);

export const analyticsRoutes = router;
export default router;
