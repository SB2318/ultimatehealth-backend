const { HealthResource } = require('../models/HealthResource');
const DiscoveredItem = require('../models/DiscoveredItem');

function tokenizeTitle(title) {
  return new Set(
    String(title || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
}

function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Checks if a resource or discovered item is a duplicate by:
 * 1. Normalized URL
 * 2. Content hash
 * 3. Similar title (>= 0.8 Jaccard similarity) among active/pending resources
 */
async function findDuplicate({ normalizedUrl, contentHash, title }) {
  if (normalizedUrl) {
    const existingByUrl = await HealthResource.findOne({
      normalizedSourceUrl: normalizedUrl,
      publicationStatus: { $ne: 'REJECTED' },
    }).lean();
    if (existingByUrl) {
      return { isDuplicate: true, reason: 'URL_MATCH', existingResource: existingByUrl };
    }
  }

  if (contentHash) {
    const existingByHash = await HealthResource.findOne({
      contentHash,
      publicationStatus: { $ne: 'REJECTED' },
    }).lean();
    if (existingByHash) {
      return { isDuplicate: true, reason: 'CONTENT_HASH_MATCH', existingResource: existingByHash };
    }
  }

  if (title) {
    const candidates = await HealthResource.find(
      { publicationStatus: { $in: ['PENDING_VERIFICATION', 'APPROVED', 'PUBLISHED'] } },
      { title: 1, sourceUrl: 1, publicationStatus: 1 }
    )
      .limit(200)
      .lean();

    const targetTokens = tokenizeTitle(title);
    for (const candidate of candidates) {
      const similarity = jaccardSimilarity(targetTokens, tokenizeTitle(candidate.title));
      if (similarity >= 0.8) {
        return { isDuplicate: true, reason: 'SIMILAR_TITLE', existingResource: candidate };
      }
    }
  }

  return { isDuplicate: false, reason: null, existingResource: null };
}

async function findDuplicateDiscoveredItem({ normalizedUrl, contentHash }) {
  return DiscoveredItem.findOne({
    $or: [{ normalizedUrl }, { contentHash }],
    processingStatus: { $ne: 'PROCESSING_FAILED' },
  }).lean();
}

module.exports = {
  findDuplicate,
  findDuplicateDiscoveredItem,
  jaccardSimilarity,
};
