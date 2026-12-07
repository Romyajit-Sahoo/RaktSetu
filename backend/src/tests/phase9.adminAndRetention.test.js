const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../../app');
const { Hospital, BloodBank, Upload, AuditLog, ensureAllIndexes } = require('../models');
const { cleanupExpiredUploads } = require('../jobs/retention.job');
const { seed, SYNTHETIC_STAFF_USERS, SYNTHETIC_SEED_PASSWORD } = require('../seed/seed');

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

async function loginAs(phone) {
  const res = await request(app).post('/api/v1/auth/login').send({
    phone,
    password: SYNTHETIC_SEED_PASSWORD,
  });
  expect(res.status).toBe(200);
  return res.body.data;
}

describe('Phase 9: Admin Approvals, Audit Log Viewer & Upload Retention', () => {
  test('Admin can list pending entities, approve hospital/bloodbank/staff, and filter audit logs; non-admin gets 403', async () => {
    await seed();

    const adminAuth = await loginAs(SYNTHETIC_STAFF_USERS[0].phone);
    const coordAuth = await loginAs(SYNTHETIC_STAFF_USERS[1].phone);

    // Register a pending coordinator user + unverified hospital & blood bank
    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Pending Synthetic Staff',
      phone: '9888000111',
      password: SYNTHETIC_SEED_PASSWORD,
      role: 'coordinator',
    });
    expect(regRes.status).toBe(201);

    const pendingHospital = await Hospital.create({
      name: 'Pending Synthetic Hospital',
      address: 'Puri Road',
      city: 'Puri',
      location: { type: 'Point', coordinates: [85.83, 19.81] },
      verified: false,
    });

    const pendingBank = await BloodBank.create({
      name: 'Pending Synthetic Blood Bank',
      address: 'Puri Circle',
      city: 'Puri',
      phone: '06752-000099',
      location: { type: 'Point', coordinates: [85.832, 19.812] },
      verified: false,
    });

    // Non-admin blocked with 403
    const coordDenied = await request(app)
      .get('/api/v1/admin/pending')
      .set('Authorization', `Bearer ${coordAuth.accessToken}`);
    expect(coordDenied.status).toBe(403);

    // Admin lists pending
    const pendingRes = await request(app)
      .get('/api/v1/admin/pending')
      .set('Authorization', `Bearer ${adminAuth.accessToken}`);
    expect(pendingRes.status).toBe(200);
    expect(pendingRes.body.data.users.some((u) => u.id === regRes.body.data.userId)).toBe(true);
    expect(
      pendingRes.body.data.hospitals.some((h) => h.id === pendingHospital._id.toString())
    ).toBe(true);
    expect(pendingRes.body.data.bloodBanks.some((b) => b.id === pendingBank._id.toString())).toBe(
      true
    );

    // Approve hospital, blood bank, and staff user
    const approveHospRes = await request(app)
      .patch(`/api/v1/admin/approve/${pendingHospital._id}`)
      .set('Authorization', `Bearer ${adminAuth.accessToken}`)
      .send({ approved: true, entityType: 'hospital' });
    expect(approveHospRes.status).toBe(200);
    expect(approveHospRes.body.data.verified).toBe(true);

    const approveBankRes = await request(app)
      .patch(`/api/v1/admin/approve/${pendingBank._id}`)
      .set('Authorization', `Bearer ${adminAuth.accessToken}`)
      .send({ approved: true, entityType: 'bloodbank' });
    expect(approveBankRes.status).toBe(200);
    expect(approveBankRes.body.data.verified).toBe(true);

    const approveUserRes = await request(app)
      .patch(`/api/v1/admin/approve/${regRes.body.data.userId}`)
      .set('Authorization', `Bearer ${adminAuth.accessToken}`)
      .send({ approved: true, entityType: 'user' });
    expect(approveUserRes.status).toBe(200);
    expect(approveUserRes.body.data.status).toBe('approved');

    // Approved user can now log in
    const approvedLogin = await loginAs('9888000111');
    expect(approvedLogin.role).toBe('coordinator');

    // Filter audit logs by action
    const logsRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .query({ action: 'admin.approval_updated', entityId: pendingHospital._id.toString() })
      .set('Authorization', `Bearer ${adminAuth.accessToken}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.items.length).toBe(1);
    expect(logsRes.body.data.items[0].actor).toBe(adminAuth.user.id);
  });

  test('Upload retention cleanup removes expired slip files and keeps non-expired ones', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'raktasetu-ret-'));
    const expiredPath = path.join(tmpDir, 'expired.jpg');
    const activePath = path.join(tmpDir, 'active.jpg');
    fs.writeFileSync(expiredPath, 'expired');
    fs.writeFileSync(activePath, 'active');

    await Upload.create({
      privatePath: expiredPath,
      type: 'slip_photo',
      deleteAfter: new Date(Date.now() - 60 * 1000),
    });
    await Upload.create({
      privatePath: activePath,
      type: 'slip_photo',
      deleteAfter: new Date(Date.now() + 60 * 60 * 1000),
    });

    const result = await cleanupExpiredUploads(new Date());
    expect(result.removedCount).toBe(1);
    expect(fs.existsSync(expiredPath)).toBe(false);
    expect(fs.existsSync(activePath)).toBe(true);
    expect(await Upload.countDocuments({})).toBe(1);
    expect(await AuditLog.countDocuments({ action: 'upload.expired_cleaned' })).toBe(1);

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
