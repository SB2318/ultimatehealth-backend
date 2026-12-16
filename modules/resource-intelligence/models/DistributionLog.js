const mongoose = require('mongoose');

const distributionLogSchema = new mongoose.Schema(
  {
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HealthResource',
      required: true,
      index: true,
    },
    channel: {
      type: String,
      required: true,
      enum: ['PUBLIC_API', 'WEB', 'MOBILE', 'DIGEST'],
      default: 'PUBLIC_API',
    },
    deliveryStatus: {
      type: String,
      required: true,
      enum: ['DELIVERED', 'FAILED', 'PENDING'],
      default: 'DELIVERED',
    },
    distributedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    collection: 'distribution_logs',
  }
);

module.exports = mongoose.model('DistributionLog', distributionLogSchema);
