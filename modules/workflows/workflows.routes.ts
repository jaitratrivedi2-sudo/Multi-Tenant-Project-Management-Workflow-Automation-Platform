import { OrgRole } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { auditLog } from '../../middleware/auditLogger';
import { requireRole } from '../../middleware/rbac';
import { tenantIsolation } from '../../middleware/tenantIsolation';
import { workflowsController } from './workflows.controller';

const router = Router();

router.get(
  '/organizations/:orgId/workflows',
  authenticate,
  tenantIsolation,
  workflowsController.getWorkflowRules,
);

router.post(
  '/organizations/:orgId/workflows',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN),
  auditLog('WORKFLOW_CREATED', 'WorkflowRule'),
  workflowsController.createWorkflowRule,
);

router.patch(
  '/organizations/:orgId/workflows/:ruleId',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN),
  auditLog('WORKFLOW_UPDATED', 'WorkflowRule'),
  workflowsController.updateWorkflowRule,
);

router.delete(
  '/organizations/:orgId/workflows/:ruleId',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN),
  auditLog('WORKFLOW_DELETED', 'WorkflowRule'),
  workflowsController.deleteWorkflowRule,
);

// Header-scoped aliases (X-Org-Id)
router.get(
  '/workflows',
  authenticate,
  tenantIsolation,
  workflowsController.getWorkflowRules,
);

router.post(
  '/workflows',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN),
  auditLog('WORKFLOW_CREATED', 'WorkflowRule'),
  workflowsController.createWorkflowRule,
);

router.patch(
  '/workflows/:ruleId',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN),
  auditLog('WORKFLOW_UPDATED', 'WorkflowRule'),
  workflowsController.updateWorkflowRule,
);

router.delete(
  '/workflows/:ruleId',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN),
  auditLog('WORKFLOW_DELETED', 'WorkflowRule'),
  workflowsController.deleteWorkflowRule,
);

export const workflowsRoutes = router;
export default router;
