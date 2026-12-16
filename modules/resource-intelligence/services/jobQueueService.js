const cron = require('node-cron');
const { HealthResource } = require('../models/HealthResource');
const { processDiscoveredItem, discoverFromActiveSources } = require('./discoveryService');

const MAX_RETRIES = 3;
const jobHistory = new Map();

/**
 * Enqueues and executes a background job idempotently with bounded retries and exponential backoff.
 */
async function enqueueJob(jobKey, fn, { maxRetries = MAX_RETRIES } = {}) {
  if (jobHistory.get(jobKey)?.status === 'RUNNING') {
    return { skipped: true, reason: 'ALREADY_RUNNING' };
  }

  jobHistory.set(jobKey, { status: 'RUNNING', attempts: 0, updatedAt: new Date() });

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      const result = await fn();
      jobHistory.set(jobKey, { status: 'COMPLETED', attempts: attempt, updatedAt: new Date() });
      return { skipped: false, status: 'COMPLETED', result };
    } catch (err) {
      jobHistory.set(jobKey, {
        status: attempt === maxRetries ? 'FAILED' : 'RETRYING',
        attempts: attempt,
        lastError: err.message,
        updatedAt: new Date(),
      });
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 500 * Math.pow(2, attempt - 1)));
      } else {
        return { skipped: false, status: 'FAILED', error: err.message };
      }
    }
  }
}

async function runExpirationCheck() {
  const now = new Date();
  const result = await HealthResource.updateMany(
    {
      publicationStatus: 'PUBLISHED',
      $or: [{ expiresAt: { $lte: now } }, { deadline: { $lte: now } }],
    },
    { $set: { publicationStatus: 'EXPIRED' } }
  );
  return { expiredCount: result.modifiedCount || 0 };
}

function startScheduledJobs() {
  if (process.env.NODE_ENV === 'test') return [];

  // Run expiration check every hour
  const expirationTask = cron.schedule('0 * * * *', () => {
    enqueueJob(`expiration-${new Date().toISOString().slice(0, 13)}`, runExpirationCheck).catch((err) =>
      console.error('[ResourceIntelligence] Expiration job error:', err.message)
    );
  });

  // Run source discovery every 6 hours
  const discoveryTask = cron.schedule('0 */6 * * *', () => {
    enqueueJob(`discovery-${new Date().toISOString().slice(0, 13)}`, discoverFromActiveSources).catch((err) =>
      console.error('[ResourceIntelligence] Discovery job error:', err.message)
    );
  });

  return [expirationTask, discoveryTask];
}

function getJobStats() {
  const stats = { total: jobHistory.size, running: 0, completed: 0, failed: 0 };
  for (const entry of jobHistory.values()) {
    if (entry.status === 'RUNNING') stats.running += 1;
    else if (entry.status === 'COMPLETED') stats.completed += 1;
    else if (entry.status === 'FAILED') stats.failed += 1;
  }
  return stats;
}

module.exports = {
  enqueueJob,
  processDiscoveredItem,
  runExpirationCheck,
  startScheduledJobs,
  getJobStats,
};
