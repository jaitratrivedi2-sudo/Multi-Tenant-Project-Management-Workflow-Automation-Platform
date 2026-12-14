import { OrgRole } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../middleware/rbac';
import { tenantIsolation } from '../../middleware/tenantIsolation';
import { auditLogsController } from './auditLogs.controller';

const router = Router();

/**
 * @openapi
 * /organizations/{orgId}/audit-logs:
 *   get:
 *     tags: [Audit Logs]
 *     summary: List read-only organization audit logs (OWNER, ADMIN, or AUDITOR)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: userId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: action
 *         schema: { type: string }
 *       - in: query
 *         name: resourceType
 *         schema: { type: string }
 *       - in: query
 *         name: dateFrom
 *         schema: { type: string, format: date-time }
 *       - in: query
 *         name: dateTo
 *         schema: { type: string, format: date-time }
 *     responses:
 *       200:
 *         description: Paginated audit log entries
 */
router.get(
  '/organizations/:orgId/audit-logs',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN, OrgRole.AUDITOR),
  auditLogsController.getAuditLogs,
);

/**
 * @openapi
 * /organizations/{orgId}/audit-logs/{id}:
 *   get:
 *     tags: [Audit Logs]
 *     summary: Retrieve a single audit log entry (OWNER, ADMIN, or AUDITOR)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Audit log entry
 *       404:
 *         description: Audit log entry not found
 */
router.get(
  '/organizations/:orgId/audit-logs/:id',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN, OrgRole.AUDITOR),
  auditLogsController.getAuditLogById,
);

// Header-scoped convenience aliases (using X-Org-Id)
router.get(
  '/audit-logs',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN, OrgRole.AUDITOR),
  auditLogsController.getAuditLogs,
);

router.get(
  '/audit-logs/:id',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN, OrgRole.AUDITOR),
  auditLogsController.getAuditLogById,
);

export const auditLogsRoutes = router;
export default router;
