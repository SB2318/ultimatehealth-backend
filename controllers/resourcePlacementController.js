const mongoose = require('mongoose');
const ResourcePlacement = require('../models/ResourcePlacement');
const HealthResource = require('../models/HealthResource');

const isResourceEligibleForPlacement = (resource, now = new Date()) => {
    if (!resource) return false;
    if (resource.status !== 'published') return false;
    if (!resource.verification || resource.verification.verified !== true) return false;
    if (resource.expiresAt && new Date(resource.expiresAt) <= now) return false;
    return true;
};

const validateSchedule = (startDateInput, endDateInput) => {
    const parsedStart = startDateInput ? new Date(startDateInput) : new Date();
    if (Number.isNaN(parsedStart.getTime())) {
        return { valid: false, error: 'Invalid startDate format' };
    }

    let parsedEnd = null;
    if (endDateInput !== undefined && endDateInput !== null && endDateInput !== '') {
        parsedEnd = new Date(endDateInput);
        if (Number.isNaN(parsedEnd.getTime())) {
            return { valid: false, error: 'Invalid endDate format' };
        }
        if (parsedEnd <= parsedStart) {
            return { valid: false, error: 'endDate must be later than startDate' };
        }
    }

    return { valid: true, startDate: parsedStart, endDate: parsedEnd };
};

const sanitizePublicResource = (resource) => ({
    _id: resource._id,
    title: resource.title,
    slug: resource.slug,
    description: resource.description,
    category: resource.category,
    provider: resource.provider,
    officialUrl: resource.officialUrl,
    region: resource.region,
    country: resource.country,
    languages: resource.languages,
    eligibility: resource.eligibility,
    isFree: resource.isFree,
    sourceType: resource.sourceType,
    thumbnail: resource.thumbnail,
    tags: resource.tags,
});

const sanitizePublicPlacement = (placement) => ({
    _id: placement._id,
    name: placement.name,
    placementType: placement.placementType,
    priority: placement.priority,
    displayLimit: placement.displayLimit,
    startDate: placement.startDate,
    endDate: placement.endDate,
    resource: sanitizePublicResource(placement.resourceId),
});

// POST /api/v1/resource-placements/admin
const createAdminPlacement = async (req, res) => {
    try {
        const {
            name,
            resourceId,
            placementType = 'public_interest',
            priority = 0,
            status = 'active',
            startDate,
            endDate,
            displayLimit = 1,
        } = req.body;

        if (!name || typeof name !== 'string' || !name.trim()) {
            return res.status(400).json({
                success: false,
                error: 'Placement name is required',
            });
        }

        const normalizedName = name.trim().toLowerCase();

        if (!resourceId || !mongoose.Types.ObjectId.isValid(resourceId)) {
            return res.status(400).json({
                success: false,
                error: 'A valid resourceId is required',
            });
        }

        if (!['active', 'inactive'].includes(status)) {
            return res.status(400).json({
                success: false,
                error: 'status must be active or inactive',
            });
        }

        if (placementType !== 'public_interest') {
            return res.status(400).json({
                success: false,
                error: 'Only public_interest placementType is supported',
            });
        }

        const schedule = validateSchedule(startDate, endDate);
        if (!schedule.valid) {
            return res.status(400).json({
                success: false,
                error: schedule.error,
            });
        }

        const resource = await HealthResource.findById(resourceId);
        if (!resource) {
            return res.status(404).json({
                success: false,
                error: 'Referenced HealthResource not found',
            });
        }

        if (!isResourceEligibleForPlacement(resource)) {
            return res.status(400).json({
                success: false,
                error: 'Referenced HealthResource must be published, verified, and not expired',
            });
        }

        const existingDuplicate = await ResourcePlacement.findOne({
            name: normalizedName,
            resourceId,
        });
        if (existingDuplicate) {
            return res.status(409).json({
                success: false,
                error: 'This resource is already assigned to the specified placement location',
            });
        }

        const placement = new ResourcePlacement({
            name: normalizedName,
            resourceId,
            placementType,
            priority: Number(priority) || 0,
            status,
            startDate: schedule.startDate,
            endDate: schedule.endDate,
            displayLimit: displayLimit !== undefined ? Number(displayLimit) : 1,
            createdBy: req.userId || null,
            updatedBy: req.userId || null,
        });

        await placement.save();

        return res.status(201).json({
            success: true,
            message: 'Resource placement created successfully',
            data: placement,
        });
    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({
                success: false,
                error: 'A placement for this location and resource already exists',
            });
        }
        if (err.name === 'ValidationError') {
            const firstError = Object.values(err.errors)[0]?.message || 'Validation error';
            return res.status(400).json({
                success: false,
                error: firstError,
            });
        }
        console.error('createAdminPlacement error:', err);
        return res.status(500).json({
            success: false,
            error: err.message || 'Failed to create resource placement',
        });
    }
};

// GET /api/v1/resource-placements/admin
const getAdminPlacements = async (req, res) => {
    try {
        const { name, status, placementType, page = 1, limit = 20 } = req.query;

        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
        const skip = (pageNum - 1) * limitNum;

        const filter = {};
        if (name && typeof name === 'string') {
            filter.name = name.trim().toLowerCase();
        }
        if (status && ['active', 'inactive'].includes(status)) {
            filter.status = status;
        }
        if (placementType && typeof placementType === 'string') {
            filter.placementType = placementType.trim();
        }

        const [total, placements] = await Promise.all([
            ResourcePlacement.countDocuments(filter),
            ResourcePlacement.find(filter)
                .populate({
                    path: 'resourceId',
                    select: 'title slug category provider officialUrl status verification expiresAt',
                })
                .sort({ name: 1, priority: -1, createdAt: -1 })
                .skip(skip)
                .limit(limitNum)
                .lean(),
        ]);

        return res.status(200).json({
            success: true,
            count: placements.length,
            total,
            page: pageNum,
            limit: limitNum,
            totalPages: Math.ceil(total / limitNum) || 1,
            data: placements,
        });
    } catch (err) {
        console.error('getAdminPlacements error:', err);
        return res.status(500).json({
            success: false,
            error: err.message || 'Failed to fetch resource placements',
        });
    }
};

// PATCH /api/v1/resource-placements/admin/:id
const updateAdminPlacement = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid placement ID',
            });
        }

        const placement = await ResourcePlacement.findById(id);
        if (!placement) {
            return res.status(404).json({
                success: false,
                error: 'Resource placement not found',
            });
        }

        const updates = req.body || {};

        if (updates.status !== undefined && !['active', 'inactive'].includes(updates.status)) {
            return res.status(400).json({
                success: false,
                error: 'status must be active or inactive',
            });
        }

        if (updates.placementType !== undefined && updates.placementType !== 'public_interest') {
            return res.status(400).json({
                success: false,
                error: 'Only public_interest placementType is supported',
            });
        }

        const nextStart = updates.startDate !== undefined ? updates.startDate : placement.startDate;
        const nextEnd = updates.endDate !== undefined ? updates.endDate : placement.endDate;
        const schedule = validateSchedule(nextStart, nextEnd);
        if (!schedule.valid) {
            return res.status(400).json({
                success: false,
                error: schedule.error,
            });
        }

        const targetResourceId = updates.resourceId || placement.resourceId;
        if (!mongoose.Types.ObjectId.isValid(targetResourceId)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid resourceId',
            });
        }

        const targetStatus = updates.status !== undefined ? updates.status : placement.status;
        if (updates.resourceId !== undefined || targetStatus === 'active') {
            const resource = await HealthResource.findById(targetResourceId);
            if (!resource) {
                return res.status(404).json({
                    success: false,
                    error: 'Referenced HealthResource not found',
                });
            }
            if (!isResourceEligibleForPlacement(resource)) {
                return res.status(400).json({
                    success: false,
                    error: 'Referenced HealthResource must be published, verified, and not expired',
                });
            }
        }

        const nextName =
            updates.name !== undefined && typeof updates.name === 'string'
                ? updates.name.trim().toLowerCase()
                : placement.name;

        if (
            nextName !== placement.name ||
            String(targetResourceId) !== String(placement.resourceId)
        ) {
            const conflict = await ResourcePlacement.findOne({
                _id: { $ne: placement._id },
                name: nextName,
                resourceId: targetResourceId,
            });
            if (conflict) {
                return res.status(409).json({
                    success: false,
                    error: 'This resource is already assigned to the specified placement location',
                });
            }
        }

        placement.name = nextName;
        placement.resourceId = targetResourceId;
        if (updates.placementType !== undefined) placement.placementType = updates.placementType;
        if (updates.priority !== undefined) placement.priority = Number(updates.priority);
        if (updates.status !== undefined) placement.status = updates.status;
        placement.startDate = schedule.startDate;
        placement.endDate = schedule.endDate;
        if (updates.displayLimit !== undefined) placement.displayLimit = Number(updates.displayLimit);
        placement.updatedBy = req.userId || null;

        await placement.save();

        return res.status(200).json({
            success: true,
            message: 'Resource placement updated successfully',
            data: placement,
        });
    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({
                success: false,
                error: 'A placement for this location and resource already exists',
            });
        }
        if (err.name === 'ValidationError') {
            const firstError = Object.values(err.errors)[0]?.message || 'Validation error';
            return res.status(400).json({
                success: false,
                error: firstError,
            });
        }
        console.error('updateAdminPlacement error:', err);
        return res.status(500).json({
            success: false,
            error: err.message || 'Failed to update resource placement',
        });
    }
};

// DELETE /api/v1/resource-placements/admin/:id
const deleteAdminPlacement = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid placement ID',
            });
        }

        const placement = await ResourcePlacement.findByIdAndDelete(id);
        if (!placement) {
            return res.status(404).json({
                success: false,
                error: 'Resource placement not found',
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Resource placement deleted successfully',
            data: placement,
        });
    } catch (err) {
        console.error('deleteAdminPlacement error:', err);
        return res.status(500).json({
            success: false,
            error: err.message || 'Failed to delete resource placement',
        });
    }
};

// PATCH /api/v1/resource-placements/admin/:id/status
const updateAdminPlacementStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body || {};

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid placement ID',
            });
        }

        if (!status || !['active', 'inactive'].includes(status)) {
            return res.status(400).json({
                success: false,
                error: 'status must be active or inactive',
            });
        }

        const placement = await ResourcePlacement.findById(id);
        if (!placement) {
            return res.status(404).json({
                success: false,
                error: 'Resource placement not found',
            });
        }

        if (status === 'active') {
            const resource = await HealthResource.findById(placement.resourceId);
            if (!isResourceEligibleForPlacement(resource)) {
                return res.status(400).json({
                    success: false,
                    error: 'Cannot activate placement whose referenced HealthResource is unverified, unpublished, or expired',
                });
            }
        }

        placement.status = status;
        placement.updatedBy = req.userId || null;
        await placement.save();

        return res.status(200).json({
            success: true,
            message: `Resource placement status set to ${status}`,
            data: placement,
        });
    } catch (err) {
        console.error('updateAdminPlacementStatus error:', err);
        return res.status(500).json({
            success: false,
            error: err.message || 'Failed to update placement status',
        });
    }
};

// GET /api/v1/resource-placements/:name
const getPublicPlacementsByName = async (req, res) => {
    try {
        const rawName = req.params.name;
        const normalizedName = typeof rawName === 'string' ? rawName.trim().toLowerCase() : '';

        if (!normalizedName) {
            return res.status(400).json({
                success: false,
                error: 'Placement name is required',
            });
        }

        const now = new Date();

        const placements = await ResourcePlacement.find({
            name: normalizedName,
            status: 'active',
            placementType: 'public_interest',
            startDate: { $lte: now },
            $or: [{ endDate: null }, { endDate: { $gt: now } }],
        })
            .select('-createdBy -updatedBy -__v')
            .populate({
                path: 'resourceId',
                select:
                    'title slug description category provider officialUrl region country languages eligibility isFree sourceType thumbnail tags status verification.verified expiresAt',
            })
            .sort({ priority: -1, createdAt: -1 })
            .lean();

        const eligible = placements.filter((p) => isResourceEligibleForPlacement(p.resourceId, now));

        if (eligible.length === 0) {
            return res.status(200).json({
                success: true,
                placement: normalizedName,
                count: 0,
                data: [],
            });
        }

        const configuredLimit = Math.max(1, Number(eligible[0].displayLimit) || 1);
        const requestedLimit = req.query.limit ? parseInt(req.query.limit, 10) : null;
        const effectiveLimit =
            requestedLimit && requestedLimit > 0
                ? Math.min(20, requestedLimit, configuredLimit)
                : configuredLimit;

        const limited = eligible.slice(0, effectiveLimit).map(sanitizePublicPlacement);

        return res.status(200).json({
            success: true,
            placement: normalizedName,
            count: limited.length,
            data: limited,
        });
    } catch (err) {
        console.error('getPublicPlacementsByName error:', err);
        return res.status(500).json({
            success: false,
            error: err.message || 'Failed to fetch public resource placements',
        });
    }
};

module.exports = {
    createAdminPlacement,
    getAdminPlacements,
    updateAdminPlacement,
    deleteAdminPlacement,
    updateAdminPlacementStatus,
    getPublicPlacementsByName,
    isResourceEligibleForPlacement,
    validateSchedule,
};
