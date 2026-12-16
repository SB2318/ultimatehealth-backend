const express = require('express');
const adminAuthenticateToken = require('../../../middleware/adminAuthenticateToken');
const {
  listAdminResources,
  getAdminResourceById,
  approveResource,
  rejectResource,
  reverifyResource,
  getAnalytics,
} = require('../controllers/resourceAdminController');

const router = express.Router();

router.use(adminAuthenticateToken);

router.get('/resources', listAdminResources);
router.get('/resources/:id', getAdminResourceById);
router.patch('/resources/:id/approve', approveResource);
router.patch('/resources/:id/reject', rejectResource);
router.patch('/resources/:id/reverify', reverifyResource);
router.get('/analytics', getAnalytics);

module.exports = router;
