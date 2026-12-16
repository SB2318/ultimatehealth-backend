const axios = require('axios');
const { z } = require('zod');

const extractedResourceSchema = z.object({
  title: z.string().min(1).max(300),
  description: z.string().min(1),
  category: z.string().optional().default('Public Health'),
  eligibility: z.array(z.string()).default([]),
  deadline: z.string().nullable().default(null),
  location: z
    .object({
      city: z.string().nullable().default(null),
      state: z.string().nullable().default(null),
      country: z.string().nullable().default('India'),
    })
    .default({ city: null, state: null, country: 'India' }),
  organizer: z.string().nullable().default(''),
  applicationUrl: z.string().nullable().default(''),
  resourceType: z.string().nullable().default(''),
  keyDetails: z.array(z.string()).default([]),
  sourceUrl: z.string().min(1),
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
 * Extracts structured healthcare resource information using OpenAI.
 */
async function extractResourceWithOpenAI({ rawContent, sourceUrl }) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const err = new Error('OPENAI_API_KEY is not configured');
    err.statusCode = 503;
    throw err;
  }

  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const timeoutMs = Number(process.env.AI_PROVIDER_TIMEOUT_MS) || 15000;

  const systemPrompt = [
    'You are a structured information extraction engine for UltimateHealth.',
    'Extract only factual information present in the provided content.',
    'Do NOT invent missing information. Return null for missing scalar fields and [] for missing arrays.',
    'Return valid JSON matching this exact shape:',
    '{ "title": "", "description": "", "category": "", "eligibility": [], "deadline": null, "location": { "city": null, "state": null, "country": "India" }, "organizer": "", "applicationUrl": "", "resourceType": "", "keyDetails": [], "sourceUrl": "" }',
  ].join('\n');

  const response = await withRetry(() =>
    axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `Source URL: ${sourceUrl}\n\nContent:\n${String(rawContent).slice(0, 12000)}`,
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
    throw new Error('Empty response from OpenAI');
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new Error('OpenAI returned invalid JSON');
  }

  parsedJson.sourceUrl = parsedJson.sourceUrl || sourceUrl;
  return extractedResourceSchema.parse(parsedJson);
}

module.exports = {
  extractResourceWithOpenAI,
  extractedResourceSchema,
};
