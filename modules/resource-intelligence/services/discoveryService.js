const axios = require('axios');
const DiscoveredItem = require('../models/DiscoveredItem');
const ResourceSource = require('../models/ResourceSource');
const { HealthResource } = require('../models/HealthResource');
const VerificationLog = require('../models/VerificationLog');
const {
  validateExternalUrl,
  normalizeUrl,
  computeContentHash,
  sanitizeHtmlToText,
} = require('./urlSecurityService');
const { findDuplicate, findDuplicateDiscoveredItem } = require('./duplicateDetectionService');
const { extractResourceWithOpenAI } = require('./openaiExtractionService');
const { classifyResourceWithCerebras } = require('./cerebrasClassificationService');

async function fetchUrlContent(url) {
  const safeUrl = validateExternalUrl(url);
  const response = await axios.get(safeUrl, {
    timeout: Number(process.env.FETCH_TIMEOUT_MS) || 10000,
    maxContentLength: 2 * 1024 * 1024,
    headers: {
      'User-Agent': 'UltimateHealth-ResourceIntelligence/1.0 (+https://ultimatehealth.blog)',
      Accept: 'text/html,application/xhtml+xml,application/xml,application/json;q=0.9',
    },
  });

  if (typeof response.data === 'object') {
    return JSON.stringify(response.data);
  }
  return sanitizeHtmlToText(String(response.data || ''));
}

/**
 * Ingests a URL or permitted content into discovered_items.
 */
async function ingestResource({ sourceUrl, rawContent, sourceName = 'Admin Submission', sourceTrustLevel = 'MEDIUM', sourceId = null }) {
  const safeUrl = validateExternalUrl(sourceUrl);
  const normalizedUrl = normalizeUrl(safeUrl);

  const content = rawContent && String(rawContent).trim().length > 0
    ? sanitizeHtmlToText(String(rawContent))
    : await fetchUrlContent(safeUrl);

  if (!content || content.length < 20) {
    const err = new Error('Insufficient content extracted from source');
    err.statusCode = 400;
    throw err;
  }

  const contentHash = computeContentHash(content);
  const existing = await findDuplicateDiscoveredItem({ normalizedUrl, contentHash });
  if (existing) {
    return { item: existing, duplicate: true };
  }

  const item = await DiscoveredItem.create({
    sourceId,
    sourceName,
    sourceTrustLevel,
    sourceUrl: safeUrl,
    normalizedUrl,
    rawContent: content,
    contentHash,
    processingStatus: 'DISCOVERED',
    discoveredAt: new Date(),
  });

  return { item, duplicate: false };
}

/**
 * Processes a discovered item through OpenAI extraction, Cerebras classification,
 * and duplicate detection, creating a HealthResource in PENDING_VERIFICATION.
 */
async function processDiscoveredItem(itemId) {
  const item = await DiscoveredItem.findById(itemId);
  if (!item) {
    const err = new Error('Discovered item not found');
    err.statusCode = 404;
    throw err;
  }

  try {
    const extracted = await extractResourceWithOpenAI({
      rawContent: item.rawContent,
      sourceUrl: item.sourceUrl,
    });

    item.processingStatus = 'EXTRACTED';
    item.extractedData = extracted;
    await item.save();

    const classification = await classifyResourceWithCerebras({
      title: extracted.title,
      description: extracted.description,
      organizer: extracted.organizer,
    });

    item.processingStatus = 'CLASSIFIED';
    await item.save();

    const duplicateCheck = await findDuplicate({
      normalizedUrl: item.normalizedUrl,
      contentHash: item.contentHash,
      title: extracted.title,
    });

    if (duplicateCheck.isDuplicate) {
      item.processingStatus = 'PENDING_VERIFICATION';
      await item.save();
      return {
        status: 'DUPLICATE_DETECTED',
        reason: duplicateCheck.reason,
        existingResource: duplicateCheck.existingResource,
        discoveredItem: item,
      };
    }

    const resource = await HealthResource.create({
      discoveredItemId: item._id,
      title: extracted.title,
      description: extracted.description,
      category: classification.category,
      tags: classification.tags,
      eligibility: extracted.eligibility || [],
      deadline: extracted.deadline ? new Date(extracted.deadline) : null,
      organizer: extracted.organizer || '',
      applicationUrl: extracted.applicationUrl || item.sourceUrl,
      resourceType: extracted.resourceType || '',
      keyDetails: extracted.keyDetails || [],
      location: {
        city: extracted.location?.city || null,
        state: extracted.location?.state || null,
        country: extracted.location?.country || 'India',
      },
      sourceUrl: item.sourceUrl,
      normalizedSourceUrl: item.normalizedUrl,
      contentHash: item.contentHash,
      sourceTrustLevel: item.sourceTrustLevel,
      verificationStatus: 'AI_PROCESSED',
      publicationStatus: 'PENDING_VERIFICATION',
      expiresAt: extracted.deadline ? new Date(extracted.deadline) : null,
    });

    await VerificationLog.create({
      resourceId: resource._id,
      evidence: `Extracted from ${item.sourceUrl} (hash: ${item.contentHash.slice(0, 12)})`,
      verificationMethod: 'AI_EXTRACTION',
      status: 'SOURCE_CHECKED',
      notes: `Classified as ${classification.category} (relevance: ${classification.relevanceScore})`,
    });

    item.processingStatus = 'PENDING_VERIFICATION';
    await item.save();

    return {
      status: 'PROCESSED',
      resource,
      discoveredItem: item,
    };
  } catch (err) {
    item.processingStatus = 'PROCESSING_FAILED';
    item.errorMessage = err.message;
    await item.save();
    throw err;
  }
}

/**
 * Fetches active RSS_FEED and PUBLIC_API sources and ingests new items.
 */
async function discoverFromActiveSources() {
  const sources = await ResourceSource.find({ isActive: true, sourceType: { $in: ['RSS_FEED', 'PUBLIC_API'] } });
  const results = [];

  for (const source of sources) {
    try {
      const content = await fetchUrlContent(source.url);
      const ingested = await ingestResource({
        sourceUrl: source.url,
        rawContent: content,
        sourceName: source.name,
        sourceTrustLevel: source.trustLevel,
        sourceId: source._id,
      });
      source.lastFetchedAt = new Date();
      await source.save();
      results.push({ sourceId: source._id, status: 'OK', duplicate: ingested.duplicate });
    } catch (err) {
      results.push({ sourceId: source._id, status: 'FAILED', error: err.message });
    }
  }

  return results;
}

module.exports = {
  ingestResource,
  processDiscoveredItem,
  discoverFromActiveSources,
  fetchUrlContent,
};
