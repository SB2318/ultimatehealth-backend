const express = require('express');
const adminAuthenticateToken = require('../middleware/adminAuthenticateToken');
const {
    createAdminPlacement,
    getAdminPlacements,
    updateAdminPlacement,
    deleteAdminPlacement,
    updateAdminPlacementStatus,
    getPublicPlacementsByName,
} = require('../controllers/resourcePlacementController');

const router = express.Router();

/**
 * @openapi
 * tags:
 *   - name: Resource Placements
 *     description: Public-interest health resource placement management and public delivery APIs
 */

/**
 * @openapi
 * /v1/resource-placements/admin:
 *   post:
 *     summary: Assign a verified public-health resource to a placement location (Admin only)
 *     tags:
 *       - Resource Placements
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - resourceId
 *             properties:
 *               name:
 *                 type: string
 *                 example: homepage_banner
 *               resourceId:
 *                 type: string
 *               placementType:
 *                 type: string
 *                 enum: [public_interest]
 *               priority:
 *                 type: integer
 *                 default: 0
 *               status:
 *                 type: string
 *                 enum: [active, inactive]
 *               startDate:
 *                 type: string
 *                 format: date-time
 *               endDate:
 *                 type: string
 *                 format: date-time
 *               displayLimit:
 *                 type: integer
 *                 default: 1
 *     responses:
 *       201:
 *         description: Resource placement created successfully
 *       400:
 *         description: Invalid configuration or ineligible resource
 *       409:
 *         description: Duplicate placement assignment
 */
router.post('/admin', adminAuthenticateToken, createAdminPlacement);

/**
 * @openapi
 * /v1/resource-placements/admin:
 *   get:
 *     summary: List all resource placements for administrative management (Admin only)
 *     tags:
 *       - Resource Placements
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: name
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [active, inactive]
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *     responses:
 *       200:
 *         description: List of configured placements
 */
router.get('/admin', adminAuthenticateToken, getAdminPlacements);

/**
 * @openapi
 * /v1/resource-placements/admin/{id}:
 *   patch:
 *     summary: Update an existing resource placement configuration (Admin only)
 *     tags:
 *       - Resource Placements
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Resource placement updated successfully
 *       404:
 *         description: Placement or resource not found
 */
router.patch('/admin/:id', adminAuthenticateToken, updateAdminPlacement);

/**
 * @openapi
 * /v1/resource-placements/admin/{id}:
 *   delete:
 *     summary: Delete a resource placement (Admin only)
 *     tags:
 *       - Resource Placements
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Resource placement deleted successfully
 *       404:
 *         description: Placement not found
 */
router.delete('/admin/:id', adminAuthenticateToken, deleteAdminPlacement);

/**
 * @openapi
 * /v1/resource-placements/admin/{id}/status:
 *   patch:
 *     summary: Activate or deactivate a resource placement (Admin only)
 *     tags:
 *       - Resource Placements
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [active, inactive]
 *     responses:
 *       200:
 *         description: Placement status updated
 *       400:
 *         description: Invalid status or ineligible resource
 */
router.patch('/admin/:id/status', adminAuthenticateToken, updateAdminPlacementStatus);

/**
 * @openapi
 * /v1/resource-placements/{name}:
 *   get:
 *     summary: Retrieve active public-interest placements for a named location
 *     tags:
 *       - Resource Placements
 *     parameters:
 *       - in: path
 *         name: name
 *         required: true
 *         schema:
 *           type: string
 *           example: homepage_banner
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Eligible active placements sorted by priority
 */
router.get('/:name', getPublicPlacementsByName);

module.exports = router;
