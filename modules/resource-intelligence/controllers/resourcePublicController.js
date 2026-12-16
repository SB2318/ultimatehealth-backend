const expressAsyncHandler = require('express-async-handler');
const { HealthResource } = require('../models/HealthResource');
const DistributionLog = require('../models/DistributionLog');
const { filterNearbyResources, DEFAULT_RADIUS_KM } = require('../services/locationService');

function buildActivePublishedFilter() {
  const now = new Date();
  return {
    publicationStatus: 'PUBLISHED',
    $and: [
      { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
      { $or: [{ deadline: null }, { deadline: { $gt: now } }] },
    ],
  };
}

const getPublicResources = expressAsyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    category,
    q,
    city,
    state,
    sort = 'latest',
  } = req.query;

  const filter = buildActivePublishedFilter();
  if (category) filter.category = category;
  if (city) filter['location.city'] = { $regex: city, $options: 'i' };
  if (state) filter['location.state'] = { $regex: state, $options: 'i' };
  if (q) {
    filter.$or = [
      { title: { $regex: q, $options: 'i' } },
      { description: { $regex: q, $options: 'i' } },
      { tags: { $in: [new RegExp(q, 'i')] } },
    ];
  }

  const sortOption =
    sort === 'deadline'
      ? { isSponsored: 1, deadline: 1, createdAt: -1 }
      : { isSponsored: 1, createdAt: -1 };

  const safeLimit = Math.min(100, Math.max(1, Number(limit)));
  const safePage = Math.max(1, Number(page));
  const skip = (safePage - 1) * safeLimit;

  const [items, total] = await Promise.all([
    HealthResource.find(filter).sort(sortOption).skip(skip).limit(safeLimit).lean(),
    HealthResource.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,
    data: items,
    pagination: { page: safePage, limit: safeLimit, total },
  });
});

const getPublicResourceById = expressAsyncHandler(async (req, res) => {
  const filter = { _id: req.params.id, ...buildActivePublishedFilter() };
  const resource = await HealthResource.findOne(filter).lean();
  if (!resource) {
    return res.status(404).json({ success: false, error: 'Resource not found or not published' });
  }

  DistributionLog.create({
    resourceId: resource._id,
    channel: 'PUBLIC_API',
    deliveryStatus: 'DELIVERED',
  }).catch(() => {});

  return res.status(200).json({ success: true, data: resource });
});

const getNearbyResources = expressAsyncHandler(async (req, res) => {
  const {
    lat,
    lng,
    city,
    state,
    radiusKm = DEFAULT_RADIUS_KM,
    locationConsent = 'false',
  } = req.query;

  const consent = String(locationConsent).toLowerCase() === 'true';
  const parsedLat = lat !== undefined ? Number(lat) : undefined;
  const parsedLng = lng !== undefined ? Number(lng) : undefined;

  const filter = buildActivePublishedFilter();
  const candidates = await HealthResource.find(filter).sort({ isSponsored: 1, createdAt: -1 }).limit(200).lean();

  const nearby = filterNearbyResources(candidates, {
    lat: parsedLat,
    lng: parsedLng,
    city,
    state,
    radiusKm: Number(radiusKm) || DEFAULT_RADIUS_KM,
    locationConsent: consent,
  });

  return res.status(200).json({
    success: true,
    data: nearby,
    meta: {
      radiusKm: Number(radiusKm) || DEFAULT_RADIUS_KM,
      locationConsentApplied: consent,
    },
  });
});

module.exports = {
  getPublicResources,
  getPublicResourceById,
  getNearbyResources,
};
