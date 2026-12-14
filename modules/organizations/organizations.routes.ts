import { OrgRole } from '@prisma/client';
import { Router } from 'express';
import {
  orgController,
  resolveOrgContextFromHeaderOrToken,
} from './organizations.controller';
import { authenticate } from '../../middleware/authenticate';
import { tenantIsolation } from '../../middleware/tenantIsolation';
import { requireRole } from '../../middleware/rbac';
import { auditLog } from '../../middleware/auditLogger';

const router = Router();

/**
 * @openapi
 * /organizations:
 *   get:
 *     tags: [Organizations]
 *     summary: Get the current user's active organization (from X-Org-Id header or token context)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Organization details
 *       401:
 *         description: Unauthorized
 */
router.get(
  '/',
  authenticate,
  resolveOrgContextFromHeaderOrToken,
  orgController.getMyOrganization,
);

/**
 * @openapi
 * /organizations:
 *   post:
 *     tags: [Organizations]
 *     summary: Create a new organization workspace
 *     security:
 *       - bearerAuth: []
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
 *               logoUrl: { type: string, format: uri, nullable: true }
 *     responses:
 *       201:
 *         description: Organization created
 */
router.post('/', authenticate, orgController.createOrganization);

/**
 * @openapi
 * /organizations:
 *   patch:
 *     tags: [Organizations]
 *     summary: Update organization details (OWNER or ADMIN)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string }
 *               slug: { type: string }
 *               description: { type: string, nullable: true }
 *               logoUrl: { type: string, format: uri, nullable: true }
 *     responses:
 *       200:
 *         description: Organization updated
 *       403:
 *         description: Forbidden
 */
router.patch(
  '/',
  authenticate,
  resolveOrgContextFromHeaderOrToken,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN),
  auditLog('ORG_UPDATED', 'Organization'),
  orgController.updateOrganization,
);

/**
 * @openapi
 * /organizations/members:
 *   get:
 *     tags: [Organizations]
 *     summary: List paginated members of the active organization
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: X-Org-Id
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
 *         description: Paginated organization members
 */
router.get(
  '/members',
  authenticate,
  tenantIsolation,
  orgController.getMembers,
);

/**
 * @openapi
 * /organizations/invitations:
 *   post:
 *     tags: [Organizations]
 *     summary: Invite a user to the organization (OWNER or ADMIN)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: X-Org-Id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *               role: { type: string, enum: [ADMIN, MEMBER, AUDITOR], default: MEMBER }
 *     responses:
 *       201:
 *         description: Invitation created and email queued
 *       409:
 *         description: User already member or invitation pending
 */
router.post(
  '/invitations',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN),
  auditLog('ORG_INVITATION_SENT', 'Invitation'),
  orgController.inviteUser,
);

/**
 * @openapi
 * /organizations/invitations/{token}/accept:
 *   post:
 *     tags: [Organizations]
 *     summary: Accept an organization invitation token
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: token
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Invitation accepted and membership created
 *       400:
 *         description: Invitation expired or invalid
 *       404:
 *         description: Invitation not found
 */
router.post(
  '/invitations/:token/accept',
  authenticate,
  orgController.acceptInvitation,
);

/**
 * @openapi
 * /organizations/members/me:
 *   delete:
 *     tags: [Organizations]
 *     summary: Leave the active organization (not permitted for OWNER)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: X-Org-Id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Left organization successfully
 *       403:
 *         description: Owner cannot leave organization
 */
router.delete(
  '/members/me',
  authenticate,
  tenantIsolation,
  auditLog('ORG_MEMBER_LEFT', 'OrgMember'),
  orgController.leaveOrganization,
);

/**
 * @openapi
 * /organizations/members/{userId}:
 *   delete:
 *     tags: [Organizations]
 *     summary: Remove a member from the organization (OWNER or ADMIN)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: X-Org-Id
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Member removed
 *       403:
 *         description: Forbidden
 */
router.delete(
  '/members/:userId',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER, OrgRole.ADMIN),
  auditLog('ORG_MEMBER_REMOVED', 'OrgMember'),
  orgController.removeMember,
);

/**
 * @openapi
 * /organizations/members/{userId}/role:
 *   patch:
 *     tags: [Organizations]
 *     summary: Update an organization member role (OWNER only)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: X-Org-Id
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [role]
 *             properties:
 *               role: { type: string, enum: [ADMIN, MEMBER, AUDITOR] }
 *     responses:
 *       200:
 *         description: Member role updated
 *       403:
 *         description: Forbidden
 */
router.patch(
  '/members/:userId/role',
  authenticate,
  tenantIsolation,
  requireRole(OrgRole.OWNER),
  auditLog('ORG_MEMBER_ROLE_UPDATED', 'OrgMember'),
  orgController.updateMemberRole,
);

export const organizationsRoutes = router;
export default router;
