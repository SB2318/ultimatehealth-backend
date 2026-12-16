const HealthResource = require('../../../models/HealthResource');

const RESOURCE_STATES = [
  'DISCOVERED',
  'EXTRACTED',
  'CLASSIFIED',
  'PENDING_VERIFICATION',
  'APPROVED',
  'PUBLISHED',
  'EXPIRED',
  'PROCESSING_FAILED',
  'REJECTED',
  'REVERIFICATION_REQUIRED',
];

const RESOURCE_CATEGORIES = [
  'Government Schemes',
  'Free Healthcare',
  'Medical Camps',
  'Public Health',
  'Healthcare Education',
  'Scholarships',
  'Fellowships',
  'Healthcare Opportunities',
  'Health Awareness',
];

module.exports = {
  HealthResource,
  RESOURCE_STATES,
  RESOURCE_CATEGORIES,
};
