const expressAsyncHandler = require('express-async-handler');
const { HealthResource } = require('../models/HealthResource');
const DiscoveredItem = require('../models/DiscoveredItem');
const VerificationLog = require('../models/VerificationLog');
const { ingestResource, processDiscoveredItem } = require('../services/discoveryService');
const { assertValidTransition } = require('../services/lifecycleService');

const ingest = expressAsyncHandler(async (req, res) => {
  const { sourceUrl, rawContent, sourceName, sourceTrustLevel } = req.body;
  const result = await ingestResource({ sourceUrl, rawContent, sourceName, sourceTrustLevel });
  return res.status(result.duplicate ? 200 : 201).json({
    success: true,
    duplicate: result.duplicate,
    data: result.item,
  });
});

const processItem = expressAsyncHandler(async (req, res) => {
  const result = await processDiscoveredItem(req.params.id);
  return res.status(200).json({
    success: true,
    ...result,
  });
});

const listAdminResources = expressAsyncHandler(async (req, res) => {
  const { status, category, source, page = 1, limit = 20 } = req.query;
  const filter = {};
  if (status) filter.publicationStatus = status;
  if (category) filter.category = category;
  if (source) filter.sourceUrl = { $regex: source, $options: 'i' };

  const skip = (Math.max(1, Number(page)) - 1) * Math.min(100, Number(limit));
  const [items, total] = await Promise.all([
    HealthResource.find(filter).sort({ createdAt: -1 }).skip(skip).limit(Math.min(100, Number(limit))).lean(),
    HealthResource.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,
    data: items,
    pagination: { page: Number(page), limit: Number(limit), total },
  });
});

const getAdminResourceById = expressAsyncHandler(async (req, res) => {
  const resource = await HealthResource.findById(req.params.id).lean();
  if (!resource) {
    return res.status(404).json({ success: false, error: 'Resource not found' });
  }
  const logs = await VerificationLog.find({ resourceId: resource._id }).sort({ createdAt: -1 }).lean();
  return res.status(200).json({ success: true, data: { ...resource, verificationLogs: logs } });
});

const approveResource = expressAsyncHandler(async (req, res) => {
  const resource = await HealthResource.findById(req.params.id);
  if (!resource) {
    return res.status(404).json({ success: false, error: 'Resource not found' });
  }

  const publishImmediately = req.body?.publish !== false;
  assertValidTransition(resource.publicationStatus, 'APPROVED', { isAdminApproved: true });
  resource.publicationStatus = publishImmediately ? 'PUBLISHED' : 'APPROVED';
  resource.verificationStatus = 'HUMAN_APPROVED';
  resource.lastVerifiedAt = new Date();
  await resource.save();

  await VerificationLog.create({
    resourceId: resource._id,
    evidence: req.body?.evidence || `Admin approved source: ${resource.sourceUrl}`,
    verificationMethod: 'ADMIN_REVIEW',
    reviewerId: req.userId || null,
    status: 'APPROVED',
    notes: req.body?.notes || '',
  });

  return res.status(200).json({ success: true, data: resource });
});

const rejectResource = expressAsyncHandler(async (req, res) => {
  const resource = await HealthResource.findById(req.params.id);
  if (!resource) {
    return res.status(404).json({ success: false, error: 'Resource not found' });
  }

  assertValidTransition(resource.publicationStatus, 'REJECTED');
  resource.publicationStatus = 'REJECTED';
  resource.verificationStatus = 'REJECTED';
  resource.lastVerifiedAt = new Date();
  await resource.save();

  await VerificationLog.create({
    resourceId: resource._id,
    evidence: req.body?.evidence || 'Rejected during admin review',
    verificationMethod: 'ADMIN_REVIEW',
    reviewerId: req.userId || null,
    status: 'REJECTED',
    notes: req.body?.notes || '',
  });

  return res.status(200).json({ success: true, data: resource });
});

const reverifyResource = expressAsyncHandler(async (req, res) => {
  const resource = await HealthResource.findById(req.params.id);
  if (!resource) {
    return res.status(404).json({ success: false, error: 'Resource not found' });
  }

  assertValidTransition(resource.publicationStatus, 'REVERIFICATION_REQUIRED');
  resource.publicationStatus = 'REVERIFICATION_REQUIRED';
  resource.verificationStatus = 'REVERIFICATION_REQUIRED';
  await resource.save();

  await VerificationLog.create({
    resourceId: resource._id,
    evidence: req.body?.evidence || 'Flagged for reverification',
    verificationMethod: 'ADMIN_REVIEW',
    reviewerId: req.userId || null,
    status: 'REVERIFICATION_REQUIRED',
    notes: req.body?.notes || '',
  });

  return res.status(200).json({ success: true, data: resource });
});

const getAnalytics = expressAsyncHandler(async (req, res) => {
  const [
    totalDiscovered,
    successfullyProcessed,
    pendingVerification,
    approved,
    published,
    rejected,
    expired,
  ] = await Promise.all([
    DiscoveredItem.countDocuments(),
    DiscoveredItem.countDocuments({ processingStatus: { $in: ['EXTRACTED', 'CLASSIFIED', 'PENDING_VERIFICATION'] } }),
    HealthResource.countDocuments({ publicationStatus: 'PENDING_VERIFICATION' }),
    HealthResource.countDocuments({ publicationStatus: 'APPROVED' }),
    HealthResource.countDocuments({ publicationStatus: 'PUBLISHED' }),
    HealthResource.countDocuments({ publicationStatus: 'REJECTED' }),
    HealthResource.countDocuments({ publicationStatus: 'EXPIRED' }),
  ]);

  return res.status(200).json({
    success: true,
    data: {
      totalDiscovered,
      successfullyProcessed,
      pendingVerification,
      approved,
      published,
      rejected,
      expired,
    },
  });
});

module.exports = {
  ingest,
  processItem,
  listAdminResources,
  getAdminResourceById,
  approveResource,
  rejectResource,
  reverifyResource,
  getAnalytics,
};
