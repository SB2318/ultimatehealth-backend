const mongoose = require('mongoose');

const verificationLogSchema = new mongoose.Schema(
  {
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HealthResource',
      required: true,
      index: true,
    },
    evidence: {
      type: String,
      required: true,
      trim: true,
    },
    verificationMethod: {
      type: String,
      required: true,
      enum: ['AI_EXTRACTION', 'SOURCE_CHECK', 'ADMIN_REVIEW', 'AUTOMATED_RECHECK'],
    },
    reviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      default: null,
    },
    status: {
      type: String,
      required: true,
      enum: ['APPROVED', 'REJECTED', 'REVERIFICATION_REQUIRED', 'SOURCE_CHECKED'],
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'verification_logs',
  }
);

module.exports = mongoose.model('VerificationLog', verificationLogSchema);
