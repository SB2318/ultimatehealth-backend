const mongoose = require('mongoose');

const DEFAULT_PLACEMENT_LOCATIONS = [
    'homepage_banner',
    'homepage_sidebar',
    'article_sidebar',
    'article_footer',
    'health_awareness_page'
];

const PLACEMENT_TYPES = ['public_interest'];
const PLACEMENT_STATUSES = ['active', 'inactive'];

const resourcePlacementSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Placement name identifier is required'],
            trim: true,
            lowercase: true,
            minlength: [2, 'Placement name must be at least 2 characters long'],
            maxlength: [100, 'Placement name cannot exceed 100 characters'],
            match: [
                /^[a-z0-9][a-z0-9_-]*$/,
                'Placement name must contain only lowercase letters, numbers, underscores, or hyphens'
            ],
            index: true
        },
        resourceId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'HealthResource',
            required: [true, 'HealthResource reference is required'],
            index: true
        },
        placementType: {
            type: String,
            enum: PLACEMENT_TYPES,
            default: 'public_interest',
            required: true,
            index: true
        },
        priority: {
            type: Number,
            default: 0,
            min: [0, 'Priority cannot be negative'],
            max: [10000, 'Priority cannot exceed 10000'],
            index: true
        },
        status: {
            type: String,
            enum: PLACEMENT_STATUSES,
            default: 'active',
            required: true,
            index: true
        },
        startDate: {
            type: Date,
            default: Date.now,
            required: [true, 'Start date is required'],
            index: true
        },
        endDate: {
            type: Date,
            default: null,
            index: true,
            validate: {
                validator: function (value) {
                    if (!value || !this.startDate) return true;
                    return new Date(value) > new Date(this.startDate);
                },
                message: 'endDate must be later than startDate'
            }
        },
        displayLimit: {
            type: Number,
            default: 1,
            min: [1, 'displayLimit must be at least 1'],
            max: [20, 'displayLimit cannot exceed 20']
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'admin',
            default: null
        },
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'admin',
            default: null
        }
    },
    {
        timestamps: true
    }
);

// Prevent duplicate configuration pairing the same placement identifier with the same resource.
resourcePlacementSchema.index({ name: 1, resourceId: 1 }, { unique: true });
resourcePlacementSchema.index({ name: 1, status: 1, startDate: 1, endDate: 1, priority: -1 });

const ResourcePlacement = mongoose.model('ResourcePlacement', resourcePlacementSchema);

ResourcePlacement.DEFAULT_PLACEMENT_LOCATIONS = DEFAULT_PLACEMENT_LOCATIONS;
ResourcePlacement.PLACEMENT_TYPES = PLACEMENT_TYPES;
ResourcePlacement.PLACEMENT_STATUSES = PLACEMENT_STATUSES;

module.exports = ResourcePlacement;
