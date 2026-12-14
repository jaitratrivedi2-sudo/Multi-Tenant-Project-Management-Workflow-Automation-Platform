import { OrgRole } from '@prisma/client';
import { Router } from 'express';
import { teamsController } from './teams.controller';
import { authenticate } from '../../middleware/authenticate';
import { tenantIsolation } from '../../middleware/tenantIsolation';
import { requireRole } from '../../middleware/rbac';
import { auditLog } from '../../middleware/auditLogger';

// mergeParams allows mounting at both /api/v1/teams (with X-Org-Id) and /api/v1/orgs/:orgId/teams
const router = Router({ mergeParams: true });

/**
 * @openapi
 * /orgs/{orgId}/teams:
 *   get:
 *     tags: [Teams]
 *     summary: List all teams in the organization
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20 }
 *     responses:
 *       200:
 *         description: Paginated list of teams
 */
router.get('/', authenticate, tenantIsolation, teamsController.getTeams);

/**
 * @openapi
 * /orgs/{orgId}/teams:
 *   post:
 *     tags: [Teams]
 *     summary: Create a new team in the organization (OWNER or ADMIN)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name: { type: string }
 *               description: { type: string, nullable: true }
 *     responses:
 *       201:
 *         description: Team created successfully
 */
router.post(
  '/',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN),
  auditLog('TEAM_CREATED', 'Team'),
  teamsController.createTeam,
);

/**
 * @openapi
 * /orgs/{orgId}/teams/{teamId}:
 *   get:
 *     tags: [Teams]
 *     summary: Get team details and members
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: teamId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Team details retrieved
 *       404:
 *         description: Team not found
 */
router.get('/:teamId', authenticate, tenantIsolation, teamsController.getTeam);

/**
 * @openapi
 * /orgs/{orgId}/teams/{teamId}:
 *   patch:
 *     tags: [Teams]
 *     summary: Update team details (OWNER, ADMIN, or team LEAD)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: teamId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string }
 *               description: { type: string, nullable: true }
 *     responses:
 *       200:
 *         description: Team updated successfully
 */
router.patch(
  '/:teamId',
  authenticate,
  tenantIsolation,
  auditLog('TEAM_UPDATED', 'Team'),
  teamsController.updateTeam,
);

/**
 * @openapi
 * /orgs/{orgId}/teams/{teamId}:
 *   delete:
 *     tags: [Teams]
 *     summary: Delete a team (OWNER, ADMIN, or team LEAD)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: teamId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Team deleted successfully
 */
router.delete(
  '/:teamId',
  authenticate,
  tenantIsolation,
  auditLog('TEAM_DELETED', 'Team'),
  teamsController.deleteTeam,
);

/**
 * @openapi
 * /orgs/{orgId}/teams/{teamId}/members:
 *   post:
 *     tags: [Teams]
 *     summary: Add an organization member to a team (OWNER or ADMIN)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: teamId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId: { type: string, format: uuid }
 *               role: { type: string, enum: [LEAD, MEMBER], default: MEMBER }
 *     responses:
 *       201:
 *         description: Team member added
 */
router.post(
  '/:teamId/members',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN),
  auditLog('TEAM_MEMBER_ADDED', 'TeamMember'),
  teamsController.addMember,
);

/**
 * @openapi
 * /orgs/{orgId}/teams/{teamId}/members/{userId}:
 *   delete:
 *     tags: [Teams]
 *     summary: Remove a member from a team (OWNER or ADMIN)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: teamId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Team member removed
 */
router.delete(
  '/:teamId/members/:userId',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN),
  auditLog('TEAM_MEMBER_REMOVED', 'TeamMember'),
  teamsController.removeMember,
);

export const teamsRoutes = router;
export default router;
