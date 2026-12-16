const mongoose = require('mongoose');

const resourceSourceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    url: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },
    sourceType: {
      type: String,
      required: true,
      enum: ['ADMIN_URL', 'RSS_FEED', 'PUBLIC_API'],
    },
    trustLevel: {
      type: String,
      required: true,
      enum: ['HIGH', 'MEDIUM', 'LOW'],
      default: 'MEDIUM',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastFetchedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'resource_sources',
  }
);

resourceSourceSchema.index({ isActive: 1, sourceType: 1 });

module.exports = mongoose.model('ResourceSource', resourceSourceSchema);
