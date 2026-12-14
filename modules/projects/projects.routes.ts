import { OrgRole } from '@prisma/client';
import { Router } from 'express';
import { projectsController } from './projects.controller';
import { authenticate } from '../../middleware/authenticate';
import { tenantIsolation } from '../../middleware/tenantIsolation';
import { requireRole } from '../../middleware/rbac';
import { auditLog } from '../../middleware/auditLogger';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * /organizations/{orgId}/projects:
 *   get:
 *     tags: [Projects]
 *     summary: List projects in an organization with filtering and pagination
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [PLANNING, ACTIVE, ON_HOLD, COMPLETED, CANCELLED] }
 *       - in: query
 *         name: priority
 *         schema: { type: string, enum: [LOW, MEDIUM, HIGH, CRITICAL] }
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *       - in: query
 *         name: isArchived
 *         schema: { type: boolean }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20 }
 *     responses:
 *       200:
 *         description: Paginated projects list
 */
router.get('/', authenticate, tenantIsolation, projectsController.getProjects);

/**
 * @openapi
 * /organizations/{orgId}/projects:
 *   post:
 *     tags: [Projects]
 *     summary: Create a new project in the organization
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
 *               description: { type: string }
 *               status: { type: string, enum: [PLANNING, ACTIVE, ON_HOLD, COMPLETED, CANCELLED] }
 *               priority: { type: string, enum: [LOW, MEDIUM, HIGH, CRITICAL] }
 *               startDate: { type: string, format: date-time }
 *               endDate: { type: string, format: date-time }
 *               managerId: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Project created
 */
router.post(
  '/',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN, OrgRole.MEMBER),
  auditLog('PROJECT_CREATED', 'Project'),
  projectsController.createProject,
);

/**
 * @openapi
 * /organizations/{orgId}/projects/{projectId}:
 *   get:
 *     tags: [Projects]
 *     summary: Get full project details including members and milestones
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Project details
 *       404:
 *         description: Project not found
 */
router.get(
  '/:projectId',
  authenticate,
  tenantIsolation,
  projectsController.getProject,
);

/**
 * @openapi
 * /organizations/{orgId}/projects/{projectId}:
 *   patch:
 *     tags: [Projects]
 *     summary: Update project settings
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Project updated
 */
router.patch(
  '/:projectId',
  authenticate,
  tenantIsolation,
  auditLog('PROJECT_UPDATED', 'Project'),
  projectsController.updateProject,
);

/**
 * @openapi
 * /organizations/{orgId}/projects/{projectId}:
 *   delete:
 *     tags: [Projects]
 *     summary: Delete a project
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: force
 *         schema: { type: boolean, default: false }
 *     responses:
 *       200:
 *         description: Project deleted
 *       409:
 *         description: Project has active tasks
 */
router.delete(
  '/:projectId',
  authenticate,
  tenantIsolation,
  auditLog('PROJECT_DELETED', 'Project'),
  projectsController.deleteProject,
);

/**
 * @openapi
 * /organizations/{orgId}/projects/{projectId}/archive:
 *   post:
 *     tags: [Projects]
 *     summary: Archive a project
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Project archived
 */
router.post(
  '/:projectId/archive',
  authenticate,
  tenantIsolation,
  auditLog('PROJECT_ARCHIVED', 'Project'),
  projectsController.archiveProject,
);

/**
 * @openapi
 * /organizations/{orgId}/projects/{projectId}/members:
 *   get:
 *     tags: [Projects]
 *     summary: List project members
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Project members list
 */
router.get(
  '/:projectId/members',
  authenticate,
  tenantIsolation,
  projectsController.getProjectMembers,
);

/**
 * @openapi
 * /organizations/{orgId}/projects/{projectId}/members:
 *   post:
 *     tags: [Projects]
 *     summary: Add an organization member to the project
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: projectId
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
 *               role: { type: string, enum: [MANAGER, MEMBER, VIEWER], default: MEMBER }
 *     responses:
 *       201:
 *         description: Member added to project
 */
router.post(
  '/:projectId/members',
  authenticate,
  tenantIsolation,
  auditLog('PROJECT_MEMBER_ADDED', 'ProjectMember'),
  projectsController.addProjectMember,
);

/**
 * @openapi
 * /organizations/{orgId}/projects/{projectId}/members/{userId}:
 *   delete:
 *     tags: [Projects]
 *     summary: Remove a member from the project
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Member removed from project
 */
router.delete(
  '/:projectId/members/:userId',
  authenticate,
  tenantIsolation,
  auditLog('PROJECT_MEMBER_REMOVED', 'ProjectMember'),
  projectsController.removeProjectMember,
);

/**
 * @openapi
 * /organizations/{orgId}/projects/{projectId}/milestones:
 *   get:
 *     tags: [Projects]
 *     summary: List milestones for a project
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Project milestones
 */
router.get(
  '/:projectId/milestones',
  authenticate,
  tenantIsolation,
  projectsController.getMilestones,
);

/**
 * @openapi
 * /organizations/{orgId}/projects/{projectId}/milestones:
 *   post:
 *     tags: [Projects]
 *     summary: Create a milestone in the project
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Milestone created
 */
router.post(
  '/:projectId/milestones',
  authenticate,
  tenantIsolation,
  auditLog('MILESTONE_CREATED', 'Milestone'),
  projectsController.createMilestone,
);

/**
 * @openapi
 * /organizations/{orgId}/projects/{projectId}/milestones/{milestoneId}:
 *   patch:
 *     tags: [Projects]
 *     summary: Update a project milestone
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: milestoneId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Milestone updated
 */
router.patch(
  '/:projectId/milestones/:milestoneId',
  authenticate,
  tenantIsolation,
  auditLog('MILESTONE_UPDATED', 'Milestone'),
  projectsController.updateMilestone,
);

/**
 * @openapi
 * /organizations/{orgId}/projects/{projectId}/milestones/{milestoneId}:
 *   delete:
 *     tags: [Projects]
 *     summary: Delete a project milestone
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: milestoneId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Milestone deleted
 */
router.delete(
  '/:projectId/milestones/:milestoneId',
  authenticate,
  tenantIsolation,
  auditLog('MILESTONE_DELETED', 'Milestone'),
  projectsController.deleteMilestone,
);

/**
 * @openapi
 * /organizations/{orgId}/projects/{projectId}/activity:
 *   get:
 *     tags: [Projects]
 *     summary: Get paginated project activity timeline
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: orgId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: projectId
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
 *         description: Project activity logs
 */
router.get(
  '/:projectId/activity',
  authenticate,
  tenantIsolation,
  projectsController.getProjectActivity,
);

export const projectsRoutes = router;
export default router;
