const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');

jest.mock('../middleware/adminAuthenticateToken', () =>
    jest.fn((req, res, next) => {
        if (!req.headers.authorization) {
            return res.status(401).json({ error: 'No access token provided' });
        }
        req.userId = '64ea2f9c4a3f9c6b8b1d2345';
        req.userRole = 'Moderator';
        return next();
    })
);

jest.mock('../models/HealthResource', () => ({
    findById: jest.fn(),
}));

const ResourcePlacement = require('../models/ResourcePlacement');
const HealthResource = require('../models/HealthResource');
const resourcePlacementRoutes = require('../routes/resourcePlacementRoutes');

function buildTestApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/v1/resource-placements', resourcePlacementRoutes);
    return app;
}

describe('ResourcePlacement API & Model (#32)', () => {
    let app;
    const validResourceId = new mongoose.Types.ObjectId('650000000000000000000001');
    const secondResourceId = new mongoose.Types.ObjectId('650000000000000000000002');
    const thirdResourceId = new mongoose.Types.ObjectId('650000000000000000000003');
    const placementId = new mongoose.Types.ObjectId('660000000000000000000010');

    beforeEach(() => {
        jest.clearAllMocks();
        app = buildTestApp();
    });

    describe('Schema & validation', () => {
        it('supports canonical placement locations and rejects invalid schedule ranges', () => {
            expect(ResourcePlacement.DEFAULT_PLACEMENT_LOCATIONS).toEqual(
                expect.arrayContaining([
                    'homepage_banner',
                    'homepage_sidebar',
                    'article_sidebar',
                    'article_footer',
                    'health_awareness_page',
                ])
            );

            const invalidSchedule = new ResourcePlacement({
                name: 'homepage_banner',
                resourceId: validResourceId,
                startDate: new Date('2026-12-10T00:00:00Z'),
                endDate: new Date('2026-12-01T00:00:00Z'),
            });
            const err = invalidSchedule.validateSync();
            expect(err.errors.endDate).toBeDefined();

            const invalidName = new ResourcePlacement({
                name: 'bad placement name!',
                resourceId: validResourceId,
            });
            expect(invalidName.validateSync().errors.name).toBeDefined();
        });
    });

    describe('Authorization & Admin CRUD', () => {
        it('rejects unauthenticated requests to admin endpoints with 401', async () => {
            const res = await request(app)
                .post('/api/v1/resource-placements/admin')
                .send({ name: 'homepage_banner', resourceId: validResourceId.toHexString() });
            expect(res.statusCode).toBe(401);
        });

        it('rejects placement referencing an unverified or unpublished or expired HealthResource', async () => {
            HealthResource.findById.mockResolvedValueOnce({
                _id: validResourceId,
                status: 'draft',
                verification: { verified: true },
            });

            const draftRes = await request(app)
                .post('/api/v1/resource-placements/admin')
                .set('Authorization', 'Bearer admin-token')
                .send({ name: 'homepage_banner', resourceId: validResourceId.toHexString() });
            expect(draftRes.statusCode).toBe(400);

            HealthResource.findById.mockResolvedValueOnce({
                _id: validResourceId,
                status: 'published',
                verification: { verified: false },
            });

            const unverifiedRes = await request(app)
                .post('/api/v1/resource-placements/admin')
                .set('Authorization', 'Bearer admin-token')
                .send({ name: 'homepage_banner', resourceId: validResourceId.toHexString() });
            expect(unverifiedRes.statusCode).toBe(400);

            HealthResource.findById.mockResolvedValueOnce({
                _id: validResourceId,
                status: 'published',
                verification: { verified: true },
                expiresAt: new Date(Date.now() - 60000),
            });

            const expiredRes = await request(app)
                .post('/api/v1/resource-placements/admin')
                .set('Authorization', 'Bearer admin-token')
                .send({ name: 'homepage_banner', resourceId: validResourceId.toHexString() });
            expect(expiredRes.statusCode).toBe(400);
        });

        it('rejects duplicate (name, resourceId) placement configuration with 409', async () => {
            HealthResource.findById.mockResolvedValue({
                _id: validResourceId,
                status: 'published',
                verification: { verified: true },
            });
            const findOneSpy = jest
                .spyOn(ResourcePlacement, 'findOne')
                .mockResolvedValueOnce({ _id: placementId });

            const res = await request(app)
                .post('/api/v1/resource-placements/admin')
                .set('Authorization', 'Bearer admin-token')
                .send({ name: 'homepage_banner', resourceId: validResourceId.toHexString() });

            expect(res.statusCode).toBe(409);
            findOneSpy.mockRestore();
        });

        it('creates placement successfully for a verified and published HealthResource', async () => {
            HealthResource.findById.mockResolvedValue({
                _id: validResourceId,
                status: 'published',
                verification: { verified: true },
                expiresAt: null,
            });
            const findOneSpy = jest.spyOn(ResourcePlacement, 'findOne').mockResolvedValueOnce(null);
            const saveSpy = jest
                .spyOn(ResourcePlacement.prototype, 'save')
                .mockResolvedValueOnce(true);

            const res = await request(app)
                .post('/api/v1/resource-placements/admin')
                .set('Authorization', 'Bearer admin-token')
                .send({
                    name: 'Article_Sidebar',
                    resourceId: validResourceId.toHexString(),
                    priority: 10,
                    displayLimit: 2,
                });

            expect(res.statusCode).toBe(201);
            expect(res.body.success).toBe(true);
            expect(res.body.data.name).toBe('article_sidebar');
            expect(res.body.data.priority).toBe(10);
            expect(res.body.data.displayLimit).toBe(2);
            expect(saveSpy).toHaveBeenCalledTimes(1);

            findOneSpy.mockRestore();
            saveSpy.mockRestore();
        });

        it('toggles placement status cleanly and blocks activating archived resource placements', async () => {
            const doc = {
                _id: placementId,
                name: 'homepage_banner',
                resourceId: validResourceId,
                status: 'inactive',
                save: jest.fn().mockResolvedValue(true),
            };
            const findByIdSpy = jest.spyOn(ResourcePlacement, 'findById').mockResolvedValue(doc);
            HealthResource.findById.mockResolvedValueOnce({
                _id: validResourceId,
                status: 'archived',
                verification: { verified: true },
            });

            const blockedRes = await request(app)
                .patch(`/api/v1/resource-placements/admin/${placementId.toHexString()}/status`)
                .set('Authorization', 'Bearer admin-token')
                .send({ status: 'active' });
            expect(blockedRes.statusCode).toBe(400);

            HealthResource.findById.mockResolvedValueOnce({
                _id: validResourceId,
                status: 'published',
                verification: { verified: true },
            });
            const okRes = await request(app)
                .patch(`/api/v1/resource-placements/admin/${placementId.toHexString()}/status`)
                .set('Authorization', 'Bearer admin-token')
                .send({ status: 'active' });
            expect(okRes.statusCode).toBe(200);
            expect(doc.status).toBe('active');

            findByIdSpy.mockRestore();
        });

        it('deletes a placement via DELETE /admin/:id', async () => {
            const delSpy = jest
                .spyOn(ResourcePlacement, 'findByIdAndDelete')
                .mockResolvedValueOnce({ _id: placementId, name: 'homepage_banner' });

            const res = await request(app)
                .delete(`/api/v1/resource-placements/admin/${placementId.toHexString()}`)
                .set('Authorization', 'Bearer admin-token');
            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            delSpy.mockRestore();
        });
    });

    describe('Public GET /api/v1/resource-placements/:name', () => {
        function mockPlacementQuery(docs) {
            const leanMock = jest.fn().mockResolvedValue(docs);
            const sortMock = jest.fn().mockReturnValue({ lean: leanMock });
            const populateMock = jest.fn().mockReturnValue({ sort: sortMock });
            const selectMock = jest.fn().mockReturnValue({ populate: populateMock });
            const spy = jest.spyOn(ResourcePlacement, 'find').mockReturnValue({ select: selectMock });
            return { spy, sortMock };
        }

        it('filters out archived/expired/unverified resources, enforces displayLimit, and strips admin metadata', async () => {
            const { spy: findSpy, sortMock } = mockPlacementQuery([
                {
                    _id: new mongoose.Types.ObjectId(),
                    name: 'homepage_banner',
                    placementType: 'public_interest',
                    priority: 50,
                    displayLimit: 2,
                    startDate: new Date('2026-01-01T00:00:00Z'),
                    endDate: null,
                    createdBy: 'admin-secret-id',
                    resourceId: {
                        _id: secondResourceId,
                        title: 'Archived Campaign',
                        slug: 'archived-campaign',
                        status: 'archived',
                        verification: { verified: true },
                    },
                },
                {
                    _id: new mongoose.Types.ObjectId(),
                    name: 'homepage_banner',
                    placementType: 'public_interest',
                    priority: 30,
                    displayLimit: 2,
                    startDate: new Date('2026-01-01T00:00:00Z'),
                    endDate: null,
                    createdBy: 'admin-secret-id',
                    updatedBy: 'admin-secret-id',
                    resourceId: {
                        _id: validResourceId,
                        title: 'National Tele-MANAS Helpline',
                        slug: 'tele-manas-helpline',
                        description: '24/7 free mental health support.',
                        category: 'Mental Health',
                        provider: 'MoHFW',
                        officialUrl: 'https://telemanas.mohfw.gov.in',
                        status: 'published',
                        verification: { verified: true },
                        expiresAt: null,
                    },
                },
                {
                    _id: new mongoose.Types.ObjectId(),
                    name: 'homepage_banner',
                    placementType: 'public_interest',
                    priority: 20,
                    displayLimit: 2,
                    startDate: new Date('2026-01-01T00:00:00Z'),
                    endDate: null,
                    resourceId: {
                        _id: thirdResourceId,
                        title: 'WHO Guidance Portal',
                        slug: 'who-guidance',
                        description: 'Global guidance.',
                        category: 'Public Health',
                        provider: 'WHO',
                        officialUrl: 'https://www.who.int',
                        status: 'published',
                        verification: { verified: true },
                        expiresAt: null,
                    },
                },
                {
                    _id: new mongoose.Types.ObjectId(),
                    name: 'homepage_banner',
                    placementType: 'public_interest',
                    priority: 10,
                    displayLimit: 2,
                    startDate: new Date('2026-01-01T00:00:00Z'),
                    endDate: null,
                    resourceId: {
                        _id: new mongoose.Types.ObjectId(),
                        title: 'Third Resource Exceeding Limit',
                        slug: 'third-resource',
                        description: 'Extra.',
                        category: 'Public Health',
                        provider: 'MoHFW',
                        officialUrl: 'https://www.nhp.gov.in',
                        status: 'published',
                        verification: { verified: true },
                        expiresAt: null,
                    },
                },
            ]);

            const res = await request(app).get('/api/v1/resource-placements/homepage_banner');

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.placement).toBe('homepage_banner');
            expect(res.body.count).toBe(2);
            expect(res.body.data).toHaveLength(2);
            expect(res.body.data[0].resource.slug).toBe('tele-manas-helpline');
            expect(res.body.data[1].resource.slug).toBe('who-guidance');
            expect(res.body.data[0].createdBy).toBeUndefined();
            expect(res.body.data[0].updatedBy).toBeUndefined();
            expect(res.body.data[0].resource.status).toBeUndefined();

            // Verify scheduling bounds, active status filter, and priority sort order
            expect(findSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: 'homepage_banner',
                    status: 'active',
                    placementType: 'public_interest',
                    startDate: { $lte: expect.any(Date) },
                    $or: [{ endDate: null }, { endDate: { $gt: expect.any(Date) } }],
                })
            );
            expect(sortMock).toHaveBeenCalledWith({ priority: -1, createdAt: -1 });

            findSpy.mockRestore();
        });

        it('returns empty array when no eligible active placement exists', async () => {
            const { spy: findSpy } = mockPlacementQuery([]);
            const res = await request(app).get('/api/v1/resource-placements/unknown_slot');

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.count).toBe(0);
            expect(res.body.data).toEqual([]);
            findSpy.mockRestore();
        });
    });
});
