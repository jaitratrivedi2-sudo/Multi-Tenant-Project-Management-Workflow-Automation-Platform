import { Router } from 'express';
import { usersController } from './users.controller';
import { authenticate } from '../../middleware/authenticate';
import { tenantIsolation } from '../../middleware/tenantIsolation';
import { requirePlatformAdmin } from '../../middleware/rbac';

const router = Router();

/**
 * @openapi
 * /users/platform-stats:
 *   get:
 *     tags: [System]
 *     summary: Retrieve platform-wide counts (Platform Admin only)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Platform statistics retrieved
 *       403:
 *         description: Platform administrator access required
 */
router.get(
  '/platform-stats',
  authenticate,
  requirePlatformAdmin(),
  usersController.getPlatformStats,
);

/**
 * @openapi
 * /users/search:
 *   get:
 *     tags: [Organizations]
 *     summary: Search active users within the active organization
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: X-Org-Id
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: q
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Matching users in organization
 */
router.get(
  '/search',
  authenticate,
  tenantIsolation,
  usersController.searchUsers,
);

/**
 * @openapi
 * /users/{userId}:
 *   get:
 *     tags: [Organizations]
 *     summary: Get user profile by ID within the active organization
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
 *         description: User profile retrieved
 *       404:
 *         description: User not found
 */
router.get(
  '/:userId',
  authenticate,
  tenantIsolation,
  usersController.getUserById,
);

export const usersRoutes = router;
export default router;
