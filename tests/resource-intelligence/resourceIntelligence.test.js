const mongoose = require('mongoose');
const express = require('express');
const request = require('supertest');
const axios = require('axios');

jest.mock('axios');
jest.mock('../../middleware/adminAuthenticateToken', () => (req, res, next) => {
  if (req.headers['x-test-admin'] === 'true') {
    // req.userId = new mongoose.Types.ObjectId();
    req.userId = '000000000000000000000001'; // Mocked user ID for testing
    req.userRole = 'admin';
    return next();
  }
  return res.status(401).json({ error: 'Unauthorized admin access' });
});

const { validateExternalUrl, normalizeUrl } = require('../../modules/resource-intelligence/services/urlSecurityService');
const { assertValidTransition } = require('../../modules/resource-intelligence/services/lifecycleService');
const { extractResourceWithOpenAI } = require('../../modules/resource-intelligence/services/openaiExtractionService');
const { classifyResourceWithCerebras } = require('../../modules/resource-intelligence/services/cerebrasClassificationService');
const { filterNearbyResources } = require('../../modules/resource-intelligence/services/locationService');
const resourcePublicRoutes = require('../../modules/resource-intelligence/routes/resourcePublicRoutes');
const resourceAdminRoutes = require('../../modules/resource-intelligence/routes/resourceAdminRoutes');
const { errorHandler } = require('../../middleware/errorHandler');

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/resources', resourcePublicRoutes);
  app.use('/api/v1/admin', resourceAdminRoutes);
  app.use(errorHandler);
  return app;
}

describe('Resource Intelligence Engine - Unit & API Tests', () => {
  const app = createTestApp();

  beforeEach(() => {
    process.env.OPENAI_API_KEY = 'test-openai-key';
    process.env.CEREBRAS_API_KEY = 'test-cerebras-key';
  });

  test('1 & 2. Invalid URL and SSRF protection', () => {
    expect(() => validateExternalUrl('ftp://example.com')).toThrow('Only HTTP and HTTPS URLs are permitted');
    expect(() => validateExternalUrl('http://localhost:8080/admin')).toThrow('forbidden');
    expect(() => validateExternalUrl('http://127.0.0.1/secret')).toThrow('forbidden');
    expect(() => validateExternalUrl('http://169.254.169.254/latest/meta-data')).toThrow('forbidden');
    expect(validateExternalUrl('https://pmjay.gov.in/scheme?utm_source=test')).toContain('https://pmjay.gov.in');
    expect(normalizeUrl('https://PMJAY.GOV.IN/scheme/?utm_medium=social')).toBe('https://pmjay.gov.in/scheme');
  });

  test('4. OpenAI extraction response validation', async () => {
    axios.post.mockResolvedValueOnce({
      data: {
        choices: [
          {
            message: {
              content: JSON.stringify({
                title: 'Free Vaccination Drive',
                description: 'Free polio and measles vaccination for children under 5.',
                category: 'Public Health',
                eligibility: ['Children under 5 years'],
                deadline: null,
                location: { city: 'Pune', state: 'Maharashtra', country: 'India' },
                organizer: 'Pune Municipal Corporation',
                applicationUrl: 'https://pmc.gov.in/vaccine',
                resourceType: 'Vaccination Camp',
                keyDetails: ['Bring birth certificate'],
                sourceUrl: 'https://pmc.gov.in/vaccine',
              }),
            },
          },
        ],
      },
    });

    const result = await extractResourceWithOpenAI({
      rawContent: 'Free polio and measles vaccination in Pune.',
      sourceUrl: 'https://pmc.gov.in/vaccine',
    });

    expect(result.title).toBe('Free Vaccination Drive');
    expect(result.location.city).toBe('Pune');
  });

  test('5. Cerebras classification', async () => {
    axios.post.mockResolvedValueOnce({
      data: {
        choices: [
          {
            message: {
              content: JSON.stringify({
                category: 'Medical Camps',
                tags: ['vaccination', 'pune', 'children'],
                relevanceScore: 0.95,
                isHealthcareRelevant: true,
              }),
            },
          },
        ],
      },
    });

    const result = await classifyResourceWithCerebras({
      title: 'Free Vaccination Drive',
      description: 'Free polio vaccination',
      organizer: 'PMC',
    });

    expect(result.category).toBe('Medical Camps');
    expect(result.tags).toContain('vaccination');
  });

  test('6. AI provider failure handling', async () => {
    axios.post.mockRejectedValue(new Error('Provider timeout'));
    await expect(
      extractResourceWithOpenAI({ rawContent: 'Test', sourceUrl: 'https://example.org' })
    ).rejects.toThrow('Provider timeout');
  });

  test('7. Verification state transitions', () => {
    expect(() => assertValidTransition('DISCOVERED', 'PUBLISHED')).toThrow('Invalid state transition');
    expect(() => assertValidTransition('PENDING_VERIFICATION', 'PUBLISHED')).toThrow('Invalid state transition');
    expect(() => assertValidTransition('APPROVED', 'PUBLISHED', { isAdminApproved: true })).not.toThrow();
  });

  test('10. Location consent and filtering', () => {
    const resources = [
      { title: 'Bengaluru Camp', location: { city: 'Bengaluru', state: 'Karnataka', coordinates: { lat: 12.9716, lng: 77.5946 } } },
      { title: 'Delhi Camp', location: { city: 'New Delhi', state: 'Delhi', coordinates: { lat: 28.6139, lng: 77.209 } } },
    ];

    const nearBengaluru = filterNearbyResources(resources, {
      lat: 12.97,
      lng: 77.59,
      radiusKm: 20,
      locationConsent: true,
    });
    expect(nearBengaluru).toHaveLength(1);
    expect(nearBengaluru[0].title).toBe('Bengaluru Camp');

    const manualCity = filterNearbyResources(resources, {
      city: 'New Delhi',
      locationConsent: false,
    });
    expect(manualCity).toHaveLength(1);
    expect(manualCity[0].title).toBe('Delhi Camp');
  });

  test('12. Unauthorized admin access returns 401', async () => {
    const res = await request(app).get('/api/v1/admin/resources');
    expect(res.status).toBe(401);
  });
});
