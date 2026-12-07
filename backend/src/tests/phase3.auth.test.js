const express = require('express');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../../app');
const { User, AuditLog, ensureAllIndexes } = require('../models');
const { requireAuth } = require('../middleware/auth.middleware');
const { requireRole } = require('../middleware/role.middleware');
const { errorHandler } = require('../middleware/error.middleware');
const {
  seed,
  SYNTHETIC_STAFF_USERS,
  SYNTHETIC_DONORS,
  SYNTHETIC_SEED_PASSWORD,
} = require('../seed/seed');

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

describe('Phase 3: Auth, Validation & Role Access', () => {
  test('Zod validation middleware rejects malformed register input with 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'A',
      phone: 'bad-phone',
      password: '123',
      role: 'donor',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details.length).toBeGreaterThanOrEqual(1);
  });

  test('Registration approves donor, sets staff pending, blocks public admin, and hashes password', async () => {
    const donorRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Synthetic Reg Donor',
      phone: '9100000001',
      password: 'StrongPassword#1',
      role: 'donor',
    });

    expect(donorRes.status).toBe(201);
    expect(donorRes.body).toEqual({
      success: true,
      data: {
        userId: expect.any(String),
        role: 'donor',
        status: 'approved',
      },
    });

    const savedDonor = await User.findById(donorRes.body.data.userId).lean();
    expect(savedDonor.passwordHash).not.toBe('StrongPassword#1');
    expect(savedDonor.passwordHash.startsWith('$2')).toBe(true);

    const auditEntry = await AuditLog.findOne({
      entityId: donorRes.body.data.userId,
      action: 'user.registered',
    }).lean();
    expect(auditEntry).toBeTruthy();
    expect(auditEntry.after).toEqual({ role: 'donor', status: 'approved' });

    const coordRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Synthetic Reg Coordinator',
      phone: '9100000002',
      password: 'StrongPassword#1',
      role: 'coordinator',
    });

    expect(coordRes.status).toBe(201);
    expect(coordRes.body.data.status).toBe('pending');

    const adminRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Synthetic Reg Admin',
      phone: '9100000003',
      password: 'StrongPassword#1',
      role: 'admin',
    });

    expect(adminRes.status).toBe(403);
    expect(adminRes.body.error.code).toBe('FORBIDDEN');

    const dupRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Synthetic Duplicate Donor',
      phone: '9100000001',
      password: 'StrongPassword#1',
      role: 'donor',
    });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('CONFLICT');
  });

  test('Login handles approved donor, rejects pending staff and wrong password, and supports refresh + /me', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Synthetic Login Donor',
      phone: '9200000001',
      password: 'StrongPassword#1',
      role: 'donor',
    });

    await request(app).post('/api/v1/auth/register').send({
      name: 'Synthetic Pending Staff',
      phone: '9200000002',
      password: 'StrongPassword#1',
      role: 'bloodbank',
    });

    const wrongPassRes = await request(app).post('/api/v1/auth/login').send({
      phone: '9200000001',
      password: 'WrongPassword#9',
    });
    expect(wrongPassRes.status).toBe(401);
    expect(wrongPassRes.body.error.code).toBe('UNAUTHENTICATED');

    const pendingRes = await request(app).post('/api/v1/auth/login').send({
      phone: '9200000002',
      password: 'StrongPassword#1',
    });
    expect(pendingRes.status).toBe(403);
    expect(pendingRes.body.error.code).toBe('FORBIDDEN');

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      phone: '9200000001',
      password: 'StrongPassword#1',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.success).toBe(true);
    expect(loginRes.body.data.role).toBe('donor');
    expect(loginRes.body.data.accessToken).toEqual(expect.any(String));
    expect(loginRes.body.data.refreshToken).toEqual(expect.any(String));
    expect(loginRes.body.data.user.phone).toBeUndefined();

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.role).toBe('donor');
    expect(meRes.body.data.phone).toBeUndefined();

    const unauthMeRes = await request(app).get('/api/v1/auth/me');
    expect(unauthMeRes.status).toBe(401);
    expect(unauthMeRes.body.error.code).toBe('UNAUTHENTICATED');

    const refreshRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: loginRes.body.data.refreshToken,
    });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toEqual(expect.any(String));

    const badRefreshRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: 'invalid.jwt.token',
    });
    expect(badRefreshRes.status).toBe(401);
    expect(badRefreshRes.body.error.code).toBe('UNAUTHENTICATED');
  });

  test('Seeded synthetic admin, coordinator, bloodbank, and donor accounts can all log in and role middleware enforces access', async () => {
    await seed();

    const roleRoutesApp = express();
    roleRoutesApp.get('/coordinator-only', requireAuth, requireRole('coordinator'), (_req, res) => {
      res.status(200).json({ success: true, data: { ok: true } });
    });
    roleRoutesApp.use(errorHandler);

    const tokensByRole = {};
    const accountsToTest = [
      ...SYNTHETIC_STAFF_USERS.map((u) => ({ phone: u.phone, role: u.role })),
      { phone: SYNTHETIC_DONORS[0].phone, role: 'donor' },
    ];

    for (const account of accountsToTest) {
      const res = await request(app).post('/api/v1/auth/login').send({
        phone: account.phone,
        password: SYNTHETIC_SEED_PASSWORD,
      });

      expect(res.status).toBe(200);
      expect(res.body.data.role).toBe(account.role);
      tokensByRole[account.role] = res.body.data.accessToken;
    }

    const donorOnCoordRes = await request(roleRoutesApp)
      .get('/coordinator-only')
      .set('Authorization', `Bearer ${tokensByRole.donor}`);
    expect(donorOnCoordRes.status).toBe(403);
    expect(donorOnCoordRes.body.error.code).toBe('FORBIDDEN');

    const coordOnCoordRes = await request(roleRoutesApp)
      .get('/coordinator-only')
      .set('Authorization', `Bearer ${tokensByRole.coordinator}`);
    expect(coordOnCoordRes.status).toBe(200);
    expect(coordOnCoordRes.body.data.ok).toBe(true);
  });

  test('Auth rate limiter returns 429 RATE_LIMITED after exceeding 10 attempts per 15 min', async () => {
    let rateLimitedResponse = null;

    for (let i = 0; i < 12; i += 1) {
      const res = await request(app).post('/api/v1/auth/login').send({
        phone: '9999999999',
        password: 'WrongPassword#1',
      });
      if (res.status === 429) {
        rateLimitedResponse = res;
        break;
      }
    }

    expect(rateLimitedResponse).not.toBeNull();
    expect(rateLimitedResponse.status).toBe(429);
    expect(rateLimitedResponse.body).toEqual({
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts, please try again later.',
        details: [],
      },
    });
  });
});
