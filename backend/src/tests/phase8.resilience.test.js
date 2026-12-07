const http = require('http');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { io: ioClient } = require('socket.io-client');
const app = require('../../app');
const { initSocket } = require('../sockets');
const { setIO } = require('../config/socket');
const { BloodRequest, DonorMatch, Notification, AuditLog, ensureAllIndexes } = require('../models');
const { runEscalationCheck } = require('../services/escalation.service');
const { seed, SYNTHETIC_STAFF_USERS, SYNTHETIC_SEED_PASSWORD } = require('../seed/seed');

let mongoServer;
let httpServer;
let ioServer;
let serverUrl;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await ensureAllIndexes();

  httpServer = http.createServer(app);
  ioServer = initSocket(httpServer);
  await new Promise((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => {
      const { port } = httpServer.address();
      serverUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
}, 60000);

afterAll(async () => {
  setIO(null);
  if (ioServer) {
    await new Promise((resolve) => ioServer.close(resolve));
  }
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

afterEach(async () => {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

function connectClient(auth) {
  return ioClient(serverUrl, {
    auth,
    transports: ['websocket'],
    reconnection: false,
  });
}

function waitForConnect(socket) {
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', (err) => reject(err));
  });
}

function waitForEvent(socket, eventName) {
  return new Promise((resolve) => {
    socket.once(eventName, (data) => resolve(data));
  });
}

async function loginAs(phone) {
  const res = await request(app).post('/api/v1/auth/login').send({
    phone,
    password: SYNTHETIC_SEED_PASSWORD,
  });
  expect(res.status).toBe(200);
  return res.body.data;
}

describe('Phase 8: Escalation, Spam Protection & Failure Paths', () => {
  test('Escalation job escalates overdue verification & donor_search requests, writes Notification + AuditLog, emits escalation:triggered, and exposes helpline on tracking', async () => {
    await seed();
    const coordAuth = await loginAs(SYNTHETIC_STAFF_USERS[1].phone);
    const coordSocket = connectClient({ token: coordAuth.accessToken });
    await waitForConnect(coordSocket);

    const overdueBankSearchReq = await BloodRequest.create({
      trackingToken: 'tok_overdue_verify_123456',
      bloodGroup: 'O+',
      component: 'prbc',
      units: 2,
      urgency: 'critical',
      hospitalId: coordAuth.user.hospitalId,
      hospitalName: 'AIIMS Bhubaneswar',
      patientLocation: { type: 'Point', coordinates: [85.825, 20.26] },
      status: 'bank_search',
      contactPhone: '9600000777',
    });

    const overdueDonorReq = await BloodRequest.create({
      trackingToken: 'tok_overdue_donor_123456',
      bloodGroup: 'AB-',
      component: 'prbc',
      units: 1,
      urgency: 'urgent',
      hospitalId: coordAuth.user.hospitalId,
      hospitalName: 'AIIMS Bhubaneswar',
      patientLocation: { type: 'Point', coordinates: [85.825, 20.26] },
      status: 'donor_search',
      contactPhone: '9600000778',
    });

    const escalationPromise = waitForEvent(coordSocket, 'escalation:triggered');

    // Simulate 45 minutes in the future so both VERIFY_TIMEOUT_MIN (10) and DONOR_TIMEOUT_MIN (30) expire
    const futureNow = new Date(Date.now() + 45 * 60 * 1000);
    const result = await runEscalationCheck(futureNow);

    expect(result.verifyEscalated).toBe(1);
    expect(result.donorEscalated).toBe(1);

    const escEvent = await escalationPromise;
    expect(['review_timeout', 'donor_response_timeout']).toContain(escEvent.reason);

    const notifCount = await Notification.countDocuments({ type: 'escalation' });
    expect(notifCount).toBeGreaterThanOrEqual(2);

    const auditCount = await AuditLog.countDocuments({ action: 'request.escalated' });
    expect(auditCount).toBe(2);

    // Patient tracking view returns helpline and nearby fallback banks when escalated
    const trackRes = await request(app).get(`/api/v1/requests/${overdueDonorReq.trackingToken}`);
    expect(trackRes.status).toBe(200);
    expect(trackRes.body.data.status).toBe('escalated');
    expect(trackRes.body.data.helpline).toBe('104');
    expect(Array.isArray(trackRes.body.data.nearbyBanks)).toBe(true);

    // Spam protection: bank_search request without alerts never has DonorMatch rows
    const unalertedMatches = await DonorMatch.countDocuments({
      requestId: overdueBankSearchReq._id,
    });
    expect(unalertedMatches).toBe(0);

    coordSocket.close();
  });

  test('Terminal or flagged requests cannot jump back to donor_search (409 CONFLICT)', async () => {
    await seed();
    const coordAuth = await loginAs(SYNTHETIC_STAFF_USERS[1].phone);

    const reqDoc = await BloodRequest.create({
      trackingToken: 'tok_spam_guard_12345678',
      bloodGroup: 'O+',
      component: 'prbc',
      units: 1,
      urgency: 'urgent',
      hospitalId: coordAuth.user.hospitalId,
      patientLocation: { type: 'Point', coordinates: [85.825, 20.26] },
      status: 'closed',
      contactPhone: '9600000779',
    });

    const jumpRes = await request(app)
      .patch(`/api/v1/requests/${reqDoc._id}/status`)
      .set('Authorization', `Bearer ${coordAuth.accessToken}`)
      .send({ status: 'donor_search' });

    expect(jumpRes.status).toBe(409);
    expect(jumpRes.body.error.code).toBe('CONFLICT');
  });
});
