const mongoose = require('mongoose');

const PROCESSING_STATUSES = [
  'DISCOVERED',
  'EXTRACTED',
  'CLASSIFIED',
  'PENDING_VERIFICATION',
  'PROCESSING_FAILED',
];

const discoveredItemSchema = new mongoose.Schema(
  {
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ResourceSource',
      default: null,
    },
    sourceName: {
      type: String,
      trim: true,
      default: 'Admin Submission',
    },
    sourceTrustLevel: {
      type: String,
      enum: ['HIGH', 'MEDIUM', 'LOW'],
      default: 'MEDIUM',
    },
    sourceUrl: {
      type: String,
      required: true,
      trim: true,
    },
    normalizedUrl: {
      type: String,
      required: true,
      trim: true,
    },
    rawContent: {
      type: String,
      required: true,
    },
    contentHash: {
      type: String,
      required: true,
      index: true,
    },
    processingStatus: {
      type: String,
      enum: PROCESSING_STATUSES,
      default: 'DISCOVERED',
      index: true,
    },
    extractedData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    errorMessage: {
      type: String,
      default: null,
    },
    discoveredAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    collection: 'discovered_items',
  }
);

discoveredItemSchema.index({ normalizedUrl: 1 });
discoveredItemSchema.index({ contentHash: 1, processingStatus: 1 });

module.exports = mongoose.model('DiscoveredItem', discoveredItemSchema);
