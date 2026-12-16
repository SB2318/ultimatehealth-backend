const express = require('express');
const adminAuthenticateToken = require('../../../middleware/adminAuthenticateToken');
const {
  getPublicResources,
  getPublicResourceById,
  getNearbyResources,
} = require('../controllers/resourcePublicController');
const { ingest, processItem } = require('../controllers/resourceAdminController');

const router = express.Router();

/**
 * @openapi
 * /v1/resources/ingest:
 *   post:
 *     summary: Ingest a healthcare resource URL or permitted content (Admin only)
 *     tags: [Resource Intelligence]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Resource ingested into discovery queue
 */
router.post('/ingest', adminAuthenticateToken, ingest);

/**
 * @openapi
 * /v1/resources/process/{id}:
 *   post:
 *     summary: Trigger extraction, classification, and duplicate detection (Admin only)
 *     tags: [Resource Intelligence]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Resource processed
 */
router.post('/process/:id', adminAuthenticateToken, processItem);

/**
 * @openapi
 * /v1/resources/nearby:
 *   get:
 *     summary: Get nearby published healthcare resources (optional location consent)
 *     tags: [Resource Intelligence]
 *     responses:
 *       200:
 *         description: Nearby resources retrieved
 */
router.get('/nearby', getNearbyResources);

/**
 * @openapi
 * /v1/resources:
 *   get:
 *     summary: Get active published healthcare resources
 *     tags: [Resource Intelligence]
 *     responses:
 *       200:
 *         description: Paginated list of published resources
 */
router.get('/', getPublicResources);

/**
 * @openapi
 * /v1/resources/{id}:
 *   get:
 *     summary: Get a single published healthcare resource by ID
 *     tags: [Resource Intelligence]
 *     responses:
 *       200:
 *         description: Resource details
 */
router.get('/:id', getPublicResourceById);

module.exports = router;
