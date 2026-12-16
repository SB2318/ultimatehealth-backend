const axios = require('axios');
const { z } = require('zod');
const { RESOURCE_CATEGORIES } = require('../models/HealthResource');

const classificationSchema = z.object({
  category: z.enum(RESOURCE_CATEGORIES),
  tags: z.array(z.string()).max(15).default([]),
  relevanceScore: z.number().min(0).max(1).default(0.8),
  isHealthcareRelevant: z.boolean().default(true),
});

async function withRetry(fn, { maxRetries = 2, baseDelayMs = 500 } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, baseDelayMs * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError;
}

/**
 * Classifies and tags a healthcare resource using Cerebras.
 */
async function classifyResourceWithCerebras({ title, description, organizer }) {
  const apiKey = process.env.CEREBRAS_API_KEY;
  if (!apiKey) {
    const err = new Error('CEREBRAS_API_KEY is not configured');
    err.statusCode = 503;
    throw err;
  }

  const model = process.env.CEREBRAS_MODEL || 'llama3.1-8b';
  const timeoutMs = Number(process.env.AI_PROVIDER_TIMEOUT_MS) || 15000;

  const systemPrompt = [
    'You are a healthcare resource classifier for UltimateHealth.',
    `Assign exactly one category from: ${RESOURCE_CATEGORIES.join(', ')}.`,
    'Generate 3-8 concise lowercase tags, a relevanceScore (0 to 1), and isHealthcareRelevant (boolean).',
    'Return strict JSON: { "category": "...", "tags": ["..."], "relevanceScore": 0.9, "isHealthcareRelevant": true }',
  ].join('\n');

  const response = await withRetry(() =>
    axios.post(
      'https://api.cerebras.ai/v1/chat/completions',
      {
        model,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `Title: ${title}\nOrganizer: ${organizer || 'Unknown'}\nDescription: ${description}`,
          },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: timeoutMs,
      }
    )
  );

  const rawText = response?.data?.choices?.[0]?.message?.content;
  if (!rawText) {
    throw new Error('Empty response from Cerebras');
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new Error('Cerebras returned invalid JSON');
  }

  return classificationSchema.parse(parsedJson);
}

module.exports = {
  classifyResourceWithCerebras,
  classificationSchema,
};
