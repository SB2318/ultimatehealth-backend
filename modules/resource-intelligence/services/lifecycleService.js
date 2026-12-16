const ALLOWED_TRANSITIONS = {
  DISCOVERED: ['EXTRACTED', 'PROCESSING_FAILED'],
  EXTRACTED: ['CLASSIFIED', 'PROCESSING_FAILED'],
  CLASSIFIED: ['PENDING_VERIFICATION', 'PROCESSING_FAILED'],
  PENDING_VERIFICATION: ['APPROVED', 'REJECTED', 'REVERIFICATION_REQUIRED'],
  APPROVED: ['PUBLISHED', 'REJECTED', 'REVERIFICATION_REQUIRED'],
  PUBLISHED: ['EXPIRED', 'REVERIFICATION_REQUIRED', 'REJECTED'],
  REVERIFICATION_REQUIRED: ['APPROVED', 'REJECTED', 'PUBLISHED'],
  PROCESSING_FAILED: ['DISCOVERED', 'EXTRACTED'],
  REJECTED: ['PENDING_VERIFICATION'],
  EXPIRED: ['REVERIFICATION_REQUIRED'],
};

function canTransition(fromState, toState) {
  const allowed = ALLOWED_TRANSITIONS[fromState] || [];
  return allowed.includes(toState);
}

/**
 * Validates a lifecycle state transition.
 * Throws an Error with statusCode 400 if invalid.
 */
function assertValidTransition(fromState, toState, { isAdminApproved = false } = {}) {
  if (!canTransition(fromState, toState)) {
    const err = new Error(`Invalid state transition from ${fromState} to ${toState}`);
    err.statusCode = 400;
    throw err;
  }

  if (toState === 'PUBLISHED' && !isAdminApproved && fromState !== 'APPROVED') {
    const err = new Error('Resource cannot become PUBLISHED without admin approval');
    err.statusCode = 403;
    throw err;
  }
}

module.exports = {
  ALLOWED_TRANSITIONS,
  canTransition,
  assertValidTransition,
};
