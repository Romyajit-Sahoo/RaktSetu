const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../../app');
const {
  BloodBank,
  Inventory,
  BloodRequest,
  Donor,
  DonorMatch,
  User,
  AuditLog,
  ensureAllIndexes,
} = require('../models');
const {
  ALLOWED_TRANSITIONS,
  canTransition,
  assertTransition,
} = require('../services/requestStateMachine');
const { REQUEST_STATUSES } = require('../utils/constants');
const { requestCreatePhoneLimiter } = require('../middleware/rateLimit.middleware');
const { errorHandler } = require('../middleware/error.middleware');
const { seed } = require('../seed/seed');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await ensureAllIndexes();
}, 60000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

afterEach(async () => {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

describe('Phase 4: Request State Machine, Requests API, Blood Bank & Hospital Search', () => {
  test('State machine allows all defined transitions and rejects all invalid transitions with 409 CONFLICT', () => {
    for (const fromStatus of REQUEST_STATUSES) {
      const allowedTargets = ALLOWED_TRANSITIONS[fromStatus] || [];

      for (const toStatus of REQUEST_STATUSES) {
        if (allowedTargets.includes(toStatus)) {
          expect(canTransition(fromStatus, toStatus)).toBe(true);
          expect(() => assertTransition(fromStatus, toStatus)).not.toThrow();
        } else {
          expect(canTransition(fromStatus, toStatus)).toBe(false);
          try {
            assertTransition(fromStatus, toStatus);
            throw new Error(`Expected 409 for ${fromStatus} -> ${toStatus}`);
          } catch (err) {
            expect(err.statusCode).toBe(409);
            expect(err.code).toBe('CONFLICT');
          }
        }
      }
    }

    // Explicit safety invariants
    expect(canTransition('awaiting_verification', 'donor_search')).toBe(false);
    expect(canTransition('awaiting_verification', 'fulfilled')).toBe(false);
    expect(canTransition('closed', 'verified')).toBe(false);
    expect(canTransition('unknown_state', 'verified')).toBe(false);
  });

  test('POST /api/v1/requests creates request as guest, persists separate locations, logs non-PII audit, and returns bankResults', async () => {
    await seed();

    const res1 = await request(app)
      .post('/api/v1/requests')
      .send({
        bloodGroup: 'O+',
        component: 'prbc',
        units: 2,
        urgency: 'critical',
        hospital: { name: 'Synthetic Hospital Bhubaneswar Central' },
        patientLocation: { type: 'Point', coordinates: [85.84, 20.29] },
        hospitalLocation: { type: 'Point', coordinates: [85.8256, 20.2588] },
        contactPhone: '9300000001',
        language: 'or',
        createdVia: 'form',
      });

    expect(res1.status).toBe(201);
    expect(res1.body.success).toBe(true);
    expect(res1.body.data.status).toBe('bank_search');
    expect(res1.body.data.reviewStatus).toBe('unreviewed');
    expect(res1.body.data.trackingToken.length).toBeGreaterThanOrEqual(24);
    expect(Array.isArray(res1.body.data.bankResults)).toBe(true);
    expect(res1.body.data.bankResults.length).toBeGreaterThanOrEqual(1);

    const stored = await BloodRequest.findById(res1.body.data.requestId).lean();
    expect(stored.trackingToken).toBe(res1.body.data.trackingToken);
    expect(stored.patientLocation.coordinates).toEqual([85.84, 20.29]);
    expect(stored.hospitalLocation.coordinates).toEqual([85.8256, 20.2588]);

    const audit = await AuditLog.findOne({
      entityId: res1.body.data.requestId,
      action: 'request.created',
    }).lean();
    expect(audit).toBeTruthy();
    expect(audit.after.contactPhone).toBeUndefined();
    expect(audit.after.patientLocation).toBeUndefined();

    // Helper mode + unknown bloodGroup/component
    const res2 = await request(app)
      .post('/api/v1/requests')
      .send({
        bloodGroup: 'unknown',
        component: 'unknown',
        units: 1,
        urgency: 'urgent',
        patientLocation: { type: 'Point', coordinates: [85.82, 20.3] },
        contactPhone: '9300000002',
        language: 'hi',
        createdVia: 'helper',
        submittedBy: {
          type: 'helper',
          helperName: 'Synthetic ASHA Worker',
          helperRole: 'ASHA',
          patientAgreed: true,
        },
      });

    expect(res2.status).toBe(201);
    expect(res2.body.data.trackingToken).not.toBe(res1.body.data.trackingToken);

    const invalidRes = await request(app).post('/api/v1/requests').send({
      bloodGroup: 'INVALID',
      contactPhone: '123',
    });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('GET /api/v1/requests/:trackingToken returns patient-safe 5-step tracking view without donor phones and 404 on unknown', async () => {
    const reqDoc = await BloodRequest.create({
      trackingToken: 'safe_tracking_token_xyz1234567890',
      bloodGroup: 'O+',
      component: 'prbc',
      units: 2,
      urgency: 'critical',
      hospitalName: 'Synthetic Hospital Unit 6',
      patientLocation: { type: 'Point', coordinates: [85.82, 20.29] },
      status: 'donor_search',
      createdVia: 'form',
      contactPhone: '9300000099',
      language: 'en',
    });

    const donorUser = await User.create({
      name: 'Synthetic Track Donor',
      phone: '9888888888',
      passwordHash: 'hashed',
      role: 'donor',
      status: 'approved',
    });

    const donor = await Donor.create({
      userId: donorUser._id,
      bloodGroup: 'O+',
      location: { type: 'Point', coordinates: [85.82, 20.29] },
      consents: { contact: true, location: true, notifications: true },
    });

    await DonorMatch.create({
      requestId: reqDoc._id,
      donorId: donor._id,
      status: 'willing',
      respondedAt: new Date(),
    });

    const res = await request(app).get(`/api/v1/requests/${reqDoc.trackingToken}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({
      status: 'donor_search',
      reviewStatus: 'unreviewed',
      bloodGroup: 'O+',
      component: 'prbc',
      units: 2,
      hospitalName: 'Synthetic Hospital Unit 6',
      steps: [
        { key: 'received', done: true },
        { key: 'banks_searched', done: true },
        { key: 'coordinator_notified', done: true },
        { key: 'arrangement', done: false },
        { key: 'completed', done: false },
      ],
      willingDonorCount: 1,
      helpline: '104',
      updatedAt: expect.any(String),
    });
    expect(JSON.stringify(res.body.data)).not.toContain('9888888888');
    expect(JSON.stringify(res.body.data)).not.toContain('9300000099');

    const notFoundRes = await request(app).get('/api/v1/requests/non_existent_token_999999');
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.error.code).toBe('NOT_FOUND');
  });

  test('GET /api/v1/bloodbanks/search returns distance-sorted results with green, yellow, and red stock badges', async () => {
    const bankGreen = await BloodBank.create({
      name: 'Green Fresh Bank',
      address: 'Near',
      phone: '0674-0001001',
      location: { type: 'Point', coordinates: [85.826, 20.26] },
      verified: true,
    });
    const bankYellow = await BloodBank.create({
      name: 'Yellow Partial Bank',
      address: 'Mid',
      phone: '0674-0001002',
      location: { type: 'Point', coordinates: [85.835, 20.27] },
      verified: true,
    });
    const bankRed = await BloodBank.create({
      name: 'Red Stale Bank',
      address: 'Far',
      phone: '0674-0001003',
      location: { type: 'Point', coordinates: [85.85, 20.29] },
      verified: true,
    });

    await Inventory.create([
      {
        bloodBankId: bankGreen._id,
        bloodGroup: 'O+',
        component: 'prbc',
        unitsAvailable: 4,
        lastUpdated: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2h ago
      },
      {
        bloodBankId: bankYellow._id,
        bloodGroup: 'O+',
        component: 'prbc',
        unitsAvailable: 1, // partial (< 2 requested)
        lastUpdated: new Date(Date.now() - 4 * 60 * 60 * 1000),
      },
      {
        bloodBankId: bankRed._id,
        bloodGroup: 'O+',
        component: 'prbc',
        unitsAvailable: 5,
        lastUpdated: new Date(Date.now() - 96 * 60 * 60 * 1000), // > 72h stale
      },
    ]);

    const res = await request(app).get('/api/v1/bloodbanks/search').query({
      bloodGroup: 'O+',
      component: 'prbc',
      units: 2,
      lat: 20.26,
      lng: 85.826,
      radiusKm: 25,
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.length).toBe(3);

    expect(res.body.data[0]).toMatchObject({
      name: 'Green Fresh Bank',
      reportedUnits: 4,
      stockBadge: 'green',
      directions: { lat: 20.26, lng: 85.826 },
    });
    expect(res.body.data[1]).toMatchObject({
      name: 'Yellow Partial Bank',
      reportedUnits: 1,
      stockBadge: 'yellow',
    });
    expect(res.body.data[2]).toMatchObject({
      name: 'Red Stale Bank',
      reportedUnits: 5,
      stockBadge: 'red',
    });
    expect(res.body.data[0].distanceKm).toBeLessThanOrEqual(res.body.data[1].distanceKm);
    expect(res.body.data[1].distanceKm).toBeLessThanOrEqual(res.body.data[2].distanceKm);
  });

  test('GET /api/v1/hospitals/search filters by query text and sorts by proximity when lat/lng given', async () => {
    await seed();

    const textRes = await request(app).get('/api/v1/hospitals/search').query({ q: 'AIIMS' });
    expect(textRes.status).toBe(200);
    expect(textRes.body.data.length).toBe(1);
    expect(textRes.body.data[0].name).toBe('AIIMS Bhubaneswar');

    const geoRes = await request(app)
      .get('/api/v1/hospitals/search')
      .query({ lat: 20.469, lng: 85.833 });
    expect(geoRes.status).toBe(200);
    expect(geoRes.body.data.length).toBe(3);
    expect(geoRes.body.data[0].name).toBe('SCB Medical College Cuttack');
    expect(geoRes.body.data[0].distanceKm).toBe(0);
  });

  test('POST /api/v1/requests enforces 5/hour rate limit per IP and per normalized phone with 429 RATE_LIMITED', async () => {
    // 1. Per-IP limiter on /api/v1/requests (2 requests were already sent in earlier test in this suite)
    let ipRateLimited = null;
    for (let i = 0; i < 6; i += 1) {
      const res = await request(app)
        .post('/api/v1/requests')
        .send({
          bloodGroup: 'A+',
          component: 'whole_blood',
          units: 1,
          patientLocation: { type: 'Point', coordinates: [85.82, 20.29] },
          contactPhone: `940000000${i}`,
        });
      if (res.status === 429) {
        ipRateLimited = res;
        break;
      }
    }

    expect(ipRateLimited).not.toBeNull();
    expect(ipRateLimited.status).toBe(429);
    expect(ipRateLimited.body.error.code).toBe('RATE_LIMITED');

    // 2. Per-normalized-phone limiter isolated from IP limiter
    const phoneApp = express();
    phoneApp.use(express.json());
    phoneApp.post('/test-phone-limit', requestCreatePhoneLimiter, (_req, res) => {
      res.status(201).json({ success: true });
    });
    phoneApp.use(errorHandler);

    for (let i = 0; i < 5; i += 1) {
      const okRes = await request(phoneApp)
        .post('/test-phone-limit')
        .send({ contactPhone: '9555555555' });
      expect(okRes.status).toBe(201);
    }

    const blockedPhoneRes = await request(phoneApp)
      .post('/test-phone-limit')
      .send({ contactPhone: '+919555555555' });
    expect(blockedPhoneRes.status).toBe(429);
    expect(blockedPhoneRes.body.error.code).toBe('RATE_LIMITED');
  });
});
