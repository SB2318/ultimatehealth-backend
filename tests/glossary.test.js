const request = require('supertest');
const app = require('../server');
const GlossaryTerm = require('../models/Glossary');
const { createTestAdmin, getAuthTokensForAdmin } = require('./testUtils');

describe('Glossary API Tests', () => {
  let admin, adminTokens, termId;

  beforeEach(async () => {
    admin = await createTestAdmin();
    adminTokens = await getAuthTokensForAdmin(admin);
  });

  const createHypertensionTerm = async () => {
    const res = await request(app)
      .post('/api/glossary')
      .set('Authorization', `Bearer ${adminTokens.accessToken}`)
      .send({
        term: 'Hypertension',
        slug: 'hypertension',
        definition: 'High blood pressure.',
        status: 'published'
      });
    return res.body.term._id;
  };

  describe('POST /api/glossary', () => {
    it('should allow admin to create a new term', async () => {
      const res = await request(app)
        .post('/api/glossary')
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({
          term: 'Hypertension',
          slug: 'hypertension',
          definition: 'High blood pressure.',
          status: 'published'
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.term.slug).toBe('hypertension');
      termId = res.body.term._id;
    });

    it('should reject unauthorized users', async () => {
      const res = await request(app)
        .post('/api/glossary')
        .send({
          term: 'Hypotension',
          definition: 'Low blood pressure.'
        });

      expect(res.statusCode).toBe(401);
    });
  });

  describe('GET /api/glossary', () => {
    it('should list all glossary terms', async () => {
      await createHypertensionTerm();
      const res = await request(app).get('/api/glossary');
      expect(res.statusCode).toBe(200);
      const terms = res.body.terms || res.body.data || res.body;
      expect(Array.isArray(terms)).toBe(true);
      expect(terms.length).toBeGreaterThan(0);
      expect(terms[0].term).toBe('Hypertension');
    });
  });

  describe('GET /api/glossary/search', () => {
    it('should search for terms', async () => {
      await createHypertensionTerm();
      const res = await request(app).get('/api/glossary/search?q=hypertension');
      expect(res.statusCode).toBe(200);
      expect(res.body.results.length).toBeGreaterThan(0);
    });
  });

  describe('GET /api/glossary/:slug', () => {
    it('should retrieve a single term by slug', async () => {
      await createHypertensionTerm();
      const res = await request(app).get('/api/glossary/hypertension');
      expect(res.statusCode).toBe(200);
      expect(res.body.term.term).toBe('Hypertension');
    });

    it('should return 404 for non-existent slug', async () => {
      const res = await request(app).get('/api/glossary/non-existent-term');
      expect(res.statusCode).toBe(404);
    });
  });

  describe('PUT /api/glossary/:id', () => {
    it('should allow admin to update term', async () => {
      const id = await createHypertensionTerm();
      const res = await request(app)
        .put(`/api/glossary/${id}`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({
          definition: 'A condition in which the blood pressure in the arteries is persistently elevated.'
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.term.definition).toMatch(/elevated/);
    });
  });

  describe('DELETE /api/glossary/:id', () => {
    it('should allow admin to delete term', async () => {
      const id = await createHypertensionTerm();
      const res = await request(app)
        .delete(`/api/glossary/${id}`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.message).toMatch(/deleted/i);

      const checkRes = await request(app).get('/api/glossary/hypertension');
      expect(checkRes.statusCode).toBe(404);
    });
  });
});
