const http = require('http');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { io: ioClient } = require('socket.io-client');
const app = require('../../app');
const { initSocket } = require('../sockets');
const { setIO } = require('../config/socket');
const {
  User,
  Hospital,
  Donor,
  DonorMatch,
  BloodRequest,
  Notification,
  AuditLog,
  ensureAllIndexes,
} = require('../models');
const { findPotentialDonors } = require('../services/matching.service');
const { triggerDonorAlertWave } = require('../services/donorAlert.service');
const { clearMockTimers } = require('../services/mockAutoResponder.service');
const { expireOverdueAlerts } = require('../jobs/alertWave.job');
const {
  seed,
  SYNTHETIC_STAFF_USERS,
  SYNTHETIC_DONORS,
  SYNTHETIC_SEED_PASSWORD,
  SAMPLE_MOCK_REQUEST,
} = require('../seed/seed');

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
  clearMockTimers();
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
  clearMockTimers();
  jest.restoreAllMocks();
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

describe('CR-001: Automatic Donor Alert Flow, Safeguards, Privacy & Mock Mode', () => {
  test('Reproduces exact CR-001 §11.4 wave 1 matching table (4/12 donors for O+ PRBC at AIIMS, 10 km)', async () => {
    await seed({ scenario: 'no_stock' });

    const wave1 = await findPotentialDonors({
      bloodGroup: 'O+',
      component: 'prbc',
      coordinates: [85.7746, 20.2318], // AIIMS Bhubaneswar
      patientCoordinates: [85.8245, 20.2961],
      radiusKm: 10,
      limit: 10,
      now: new Date('2026-12-07T10:00:00Z'),
    });

    expect(wave1.length).toBe(4);
    expect(wave1.map((d) => d.mockCode).sort()).toEqual(['d_01', 'd_02', 'd_03', 'd_10']);

    // Wave 3 (50 km) excluding wave 1 picks up d_06 (Debasis R., ~27.6 km away in Cuttack)
    const wave3 = await findPotentialDonors({
      bloodGroup: 'O+',
      component: 'prbc',
      coordinates: [85.7746, 20.2318],
      radiusKm: 50,
      limit: 10,
      excludeDonorIds: wave1.map((d) => d._id),
      now: new Date('2026-12-07T10:00:00Z'),
    });

    expect(wave3.map((d) => d.mockCode)).toEqual(['d_06']);
  });

  test('Patient triggers automatic wave alerts immediately; donor replies enforce shareContact privacy across REST & sockets', async () => {
    await seed({ scenario: 'no_stock' });

    const coordAuth = await loginAs(SYNTHETIC_STAFF_USERS[1].phone);
    const d01Auth = await loginAs(SYNTHETIC_DONORS[0].phone);
    const d02Auth = await loginAs(SYNTHETIC_DONORS[1].phone);
    const d01 = await Donor.findOne({ mockCode: 'd_01' }).lean();
    const d02 = await Donor.findOne({ mockCode: 'd_02' }).lean();
    const d03 = await Donor.findOne({ mockCode: 'd_03' }).lean();

    // 1. Patient creates sample request (mockCode 'h_aiims' resolved cleanly)
    const createRes = await request(app).post('/api/v1/requests').send(SAMPLE_MOCK_REQUEST);
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.status).toBe('bank_search');
    expect(createRes.body.data.reviewStatus).toBe('unreviewed');
    const { requestId, trackingToken } = createRes.body.data;

    const patientSocket = connectClient({ trackingToken });
    const coordSocket = connectClient({ token: coordAuth.accessToken });
    const d01Socket = connectClient({ token: d01Auth.accessToken });
    await Promise.all([
      waitForConnect(patientSocket),
      waitForConnect(coordSocket),
      waitForConnect(d01Socket),
    ]);

    // 2. Patient taps "Find donors near me" -> immediately alerts 4 donors without verification
    const alertsSentPromise = waitForEvent(patientSocket, 'alerts:sent');
    const donorAlertPromise = waitForEvent(d01Socket, 'donor:alert');

    const alertRes = await request(app).post(`/api/v1/requests/${trackingToken}/donor-alerts`);
    expect(alertRes.status).toBe(200);
    expect(alertRes.body.data).toMatchObject({
      wave: 1,
      alertedCount: 4,
      radiusKm: 10,
      nextWaveAvailableAt: expect.any(String),
      expiresAt: expect.any(String),
    });

    const sentEvt = await alertsSentPromise;
    expect(sentEvt.alertedCount).toBe(4);

    const donorAlertEvt = await donorAlertPromise;
    expect(donorAlertEvt).toMatchObject({
      requestRef: requestId,
      bloodGroup: 'O+',
      component: 'prbc',
      area: 'AIIMS Bhubaneswar',
      unreviewed: true,
      expiresAt: expect.any(String),
    });

    const mockNotifs = await Notification.countDocuments({
      requestId,
      type: 'donor_alert',
      channel: 'mock',
      status: 'sent',
    });
    expect(mockNotifs).toBe(4);

    // 3. Cooldown prevents immediate 2nd wave -> 429 ALERT_COOLDOWN with retryAfterSec
    const cooldownRes = await request(app).post(`/api/v1/requests/${trackingToken}/donor-alerts`);
    expect(cooldownRes.status).toBe(429);
    expect(cooldownRes.body.error.code).toBe('ALERT_COOLDOWN');
    expect(cooldownRes.body.error.details[0].retryAfterSec).toBeGreaterThan(0);

    // 4. d_01 replies willing with sharePhoneWithPatient=false -> patient sees null phone, coordinator sees phone
    const patientResp1Promise = waitForEvent(patientSocket, 'donor:response');
    const coordResp1Promise = waitForEvent(coordSocket, 'donor:response');

    const reply1 = await request(app)
      .post(`/api/v1/donors/${d01._id}/response`)
      .set('Authorization', `Bearer ${d01Auth.accessToken}`)
      .send({ requestRef: requestId, response: 'willing', sharePhoneWithPatient: false });
    expect(reply1.status).toBe(200);

    const patientResp1 = await patientResp1Promise;
    expect(patientResp1).toMatchObject({
      displayName: 'Anita D.',
      response: 'willing',
      phone: null,
    });
    expect(JSON.stringify(patientResp1)).not.toContain(SYNTHETIC_DONORS[0].phone);

    const coordResp1 = await coordResp1Promise;
    expect(coordResp1).toMatchObject({
      donorId: d01._id.toString(),
      displayName: 'Anita D.',
      response: 'willing',
      shareContact: false,
      phone: SYNTHETIC_DONORS[0].phone,
    });

    // 5. d_02 replies willing with sharePhoneWithPatient=true -> patient sees phone!
    const patientResp2Promise = waitForEvent(patientSocket, 'donor:response');
    await request(app)
      .post(`/api/v1/donors/${d02._id}/response`)
      .set('Authorization', `Bearer ${d02Auth.accessToken}`)
      .send({ requestRef: requestId, response: 'willing', sharePhoneWithPatient: true });

    const patientResp2 = await patientResp2Promise;
    expect(patientResp2).toMatchObject({
      displayName: 'Rahul S.',
      response: 'willing',
      phone: SYNTHETIC_DONORS[1].phone,
    });

    // 6. d_03 replies unavailable via dev simulation endpoint
    const simRes = await request(app).post('/api/v1/dev/mock/simulate-donor-response').send({
      requestId,
      donorId: d03._id.toString(),
      response: 'unavailable',
      sharePhone: false,
    });
    expect(simRes.status).toBe(200);

    // 7. GET /requests/:trackingToken/donor-responses returns safe list & counts only
    const responsesRes = await request(app).get(
      `/api/v1/requests/${trackingToken}/donor-responses`
    );
    expect(responsesRes.status).toBe(200);
    expect(responsesRes.body.data).toMatchObject({
      alertedCount: 4,
      waitingCount: 1,
      unavailableCount: 1,
    });
    expect(responsesRes.body.data.willing).toEqual([
      {
        displayName: 'Anita D.',
        distanceKm: expect.any(Number),
        phone: null,
        respondedAt: expect.any(String),
      },
      {
        displayName: 'Rahul S.',
        distanceKm: expect.any(Number),
        phone: SYNTHETIC_DONORS[1].phone,
        respondedAt: expect.any(String),
      },
    ]);
    // Unavailable donor name must never appear in patient view
    expect(JSON.stringify(responsesRes.body.data)).not.toContain('Priya');

    patientSocket.close();
    coordSocket.close();
    d01Socket.close();
  });

  test('Safeguards enforce 24h donor cap, per-phone daily limit, and per-IP daily limit', async () => {
    await seed({ scenario: 'no_stock' });
    const hospital = await Hospital.findOne({ mockCode: 'h_aiims' }).lean();
    const d01 = await Donor.findOne({ mockCode: 'd_01' }).lean();

    // Give d_01 3 recent sent alerts -> 24h cap should exclude d_01 from matching
    const dummyReq = await BloodRequest.create({
      trackingToken: 'tok_cap_dummy_1234567890',
      bloodGroup: 'O+',
      component: 'prbc',
      units: 1,
      hospitalId: hospital._id,
      patientLocation: { type: 'Point', coordinates: [85.82, 20.29] },
      hospitalLocation: { type: 'Point', coordinates: [85.7746, 20.2318] },
      status: 'bank_search',
      contactPhone: '9200000010',
    });

    await Notification.create([
      {
        type: 'donor_alert',
        recipient: d01.userId,
        donorId: d01._id,
        requestId: dummyReq._id,
        channel: 'mock',
        status: 'sent',
      },
      {
        type: 'donor_alert',
        recipient: d01.userId,
        donorId: d01._id,
        requestId: dummyReq._id,
        channel: 'mock',
        status: 'sent',
      },
      {
        type: 'donor_alert',
        recipient: d01.userId,
        donorId: d01._id,
        requestId: dummyReq._id,
        channel: 'mock',
        status: 'sent',
      },
    ]);

    const cappedWave = await findPotentialDonors({
      bloodGroup: 'O+',
      component: 'prbc',
      coordinates: [85.7746, 20.2318],
      radiusKm: 10,
      now: new Date('2026-12-07T10:00:00Z'),
    });
    expect(cappedWave.some((d) => d.mockCode === 'd_01')).toBe(false);
    expect(cappedWave.length).toBe(3);

    // Per-phone daily limit (max 3 distinct requests per phone per 24h)
    for (let i = 1; i <= 3; i += 1) {
      const reqDoc = await BloodRequest.create({
        trackingToken: `tok_phone_cap_${i}_12345678`,
        bloodGroup: 'O+',
        component: 'prbc',
        units: 1,
        hospitalId: hospital._id,
        patientLocation: { type: 'Point', coordinates: [85.82, 20.29] },
        hospitalLocation: { type: 'Point', coordinates: [85.7746, 20.2318] },
        status: 'bank_search',
        contactPhone: '9222222222',
      });
      await triggerDonorAlertWave(reqDoc.trackingToken, {
        ip: `10.0.0.${i}`,
        now: new Date('2026-12-07T10:00:00Z'),
      });
    }

    const req4 = await BloodRequest.create({
      trackingToken: 'tok_phone_cap_4_12345678',
      bloodGroup: 'O+',
      component: 'prbc',
      units: 1,
      hospitalId: hospital._id,
      patientLocation: { type: 'Point', coordinates: [85.82, 20.29] },
      hospitalLocation: { type: 'Point', coordinates: [85.7746, 20.2318] },
      status: 'bank_search',
      contactPhone: '9222222222',
    });

    await expect(
      triggerDonorAlertWave(req4.trackingToken, {
        ip: '10.0.0.4',
        now: new Date('2026-12-07T10:00:00Z'),
      })
    ).rejects.toMatchObject({ statusCode: 429, code: 'RATE_LIMITED' });

    // Clear donor alert notification history so donors are under 24h cap while testing per-IP daily limit
    await Notification.deleteMany({});

    // Per-IP daily limit (max 5 distinct requests per IP per 24h)
    for (let i = 1; i <= 5; i += 1) {
      const ipReq = await BloodRequest.create({
        trackingToken: `tok_ip_cap_${i}_12345678`,
        bloodGroup: 'O+',
        component: 'prbc',
        units: 1,
        hospitalId: hospital._id,
        patientLocation: { type: 'Point', coordinates: [85.82, 20.29] },
        hospitalLocation: { type: 'Point', coordinates: [85.7746, 20.2318] },
        status: 'bank_search',
        contactPhone: `933333330${i}`,
      });
      await triggerDonorAlertWave(ipReq.trackingToken, {
        ip: '192.168.10.50',
        now: new Date('2026-12-07T10:00:00Z'),
      });
      await Notification.deleteMany({});
    }

    const ipReq6 = await BloodRequest.create({
      trackingToken: 'tok_ip_cap_6_12345678',
      bloodGroup: 'O+',
      component: 'prbc',
      units: 1,
      hospitalId: hospital._id,
      patientLocation: { type: 'Point', coordinates: [85.82, 20.29] },
      hospitalLocation: { type: 'Point', coordinates: [85.7746, 20.2318] },
      status: 'bank_search',
      contactPhone: '9333333306',
    });

    await expect(
      triggerDonorAlertWave(ipReq6.trackingToken, {
        ip: '192.168.10.50',
        now: new Date('2026-12-07T10:00:00Z'),
      })
    ).rejects.toMatchObject({ statusCode: 429, code: 'RATE_LIMITED' });
  });

  test('Coordinator review/flag cancels request + pending alerts and notifies rooms; alertWave expiry marks expired', async () => {
    await seed({ scenario: 'no_stock' });
    const coordAuth = await loginAs(SYNTHETIC_STAFF_USERS[1].phone);
    const d01Auth = await loginAs(SYNTHETIC_DONORS[0].phone);
    const d01 = await Donor.findOne({ mockCode: 'd_01' }).lean();

    const createRes = await request(app).post('/api/v1/requests').send(SAMPLE_MOCK_REQUEST);
    const { requestId, trackingToken } = createRes.body.data;

    await triggerDonorAlertWave(trackingToken, {
      ip: '10.1.1.1',
      now: new Date('2026-12-07T10:00:00Z'),
    });

    const patientSocket = connectClient({ trackingToken });
    const d01Socket = connectClient({ token: d01Auth.accessToken });
    await Promise.all([waitForConnect(patientSocket), waitForConnect(d01Socket)]);

    // 1. Mark reviewed keeps request active
    const reviewOkRes = await request(app)
      .patch(`/api/v1/requests/${requestId}/review`)
      .set('Authorization', `Bearer ${coordAuth.accessToken}`)
      .send({ reviewStatus: 'reviewed', note: 'Verified slip with ward' });
    expect(reviewOkRes.status).toBe(200);
    expect(reviewOkRes.body.data.reviewStatus).toBe('reviewed');
    expect(reviewOkRes.body.data.status).toBe('donor_search');

    // 2. Flag as fake cancels request, cancels pending matches, and emits request:flagged
    const patientFlagPromise = waitForEvent(patientSocket, 'request:flagged');
    const donorFlagPromise = waitForEvent(d01Socket, 'request:flagged');

    const flagRes = await request(app)
      .patch(`/api/v1/requests/${requestId}/review`)
      .set('Authorization', `Bearer ${coordAuth.accessToken}`)
      .send({ reviewStatus: 'flagged', note: 'Duplicate prank call' });
    expect(flagRes.status).toBe(200);
    expect(flagRes.body.data.reviewStatus).toBe('flagged');
    expect(flagRes.body.data.status).toBe('cancelled');
    expect(flagRes.body.data.cancelledMatchesCount).toBe(4);

    expect(await patientFlagPromise).toEqual({ requestRef: requestId });
    expect(await donorFlagPromise).toEqual({ requestRef: requestId });

    // Donor cannot reply after alert was cancelled (409 CONFLICT)
    const lateReplyRes = await request(app)
      .post(`/api/v1/donors/${d01._id}/response`)
      .set('Authorization', `Bearer ${d01Auth.accessToken}`)
      .send({ requestRef: requestId, response: 'willing' });
    expect(lateReplyRes.status).toBe(409);

    // 3. Alert expiry job expires notified matches past expiresAt and emits alerts:expired
    const req2Res = await request(app)
      .post('/api/v1/requests')
      .send({ ...SAMPLE_MOCK_REQUEST, contactPhone: '9200000099' });
    const req2Id = req2Res.body.data.requestId;
    const req2Token = req2Res.body.data.trackingToken;

    await triggerDonorAlertWave(req2Token, {
      ip: '10.1.1.2',
      now: new Date('2026-12-07T10:00:00Z'),
    });

    const p2Socket = connectClient({ trackingToken: req2Token });
    await waitForConnect(p2Socket);
    const expiredPromise = waitForEvent(p2Socket, 'alerts:expired');

    const expiryRes = await expireOverdueAlerts(new Date('2026-12-07T11:30:00Z'));
    expect(expiryRes.expiredCount).toBe(4);
    expect(await expiredPromise).toEqual({ requestRef: req2Id });

    const expiredCount = await DonorMatch.countDocuments({
      requestId: req2Id,
      status: 'expired',
    });
    expect(expiredCount).toBe(4);

    const flagAudit = await AuditLog.findOne({
      entityId: requestId,
      action: 'request.flagged',
    }).lean();
    expect(flagAudit).toBeTruthy();

    patientSocket.close();
    d01Socket.close();
    p2Socket.close();
  });

  test('Dev mock reset switches scenarios (stock_available vs no_stock) and preserves non-mock records', async () => {
    await seed({ scenario: 'no_stock' });

    // Create a real non-mock user + donor via public registration flow
    const regUser = await request(app).post('/api/v1/auth/register').send({
      name: 'Real Volunteer Donor',
      phone: '9777888999',
      password: SYNTHETIC_SEED_PASSWORD,
      role: 'donor',
    });
    expect(regUser.status).toBe(201);
    const realAuth = await loginAs('9777888999');

    const regDonor = await request(app)
      .post('/api/v1/donors/register')
      .set('Authorization', `Bearer ${realAuth.accessToken}`)
      .send({
        bloodGroup: 'O+',
        location: { type: 'Point', coordinates: [85.775, 20.232] },
        generalArea: 'Patrapada',
        consents: { contact: true, location: true, notifications: true },
      });
    expect(regDonor.status).toBe(201);
    expect(regDonor.body.data.displayName).toBe('Real V.');

    // Reset mock data to stock_available -> Capital Hospital Blood Bank has 6 fresh O+ PRBC units; real donor stays intact
    const resetRes = await request(app)
      .post('/api/v1/dev/mock/reset')
      .send({ scenario: 'stock_available' });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.scenario).toBe('stock_available');

    const bankSearchRes = await request(app).get('/api/v1/bloodbanks/search').query({
      bloodGroup: 'O+',
      component: 'prbc',
      units: 2,
      lat: 20.2318,
      lng: 85.7746,
      radiusKm: 25,
    });
    expect(bankSearchRes.status).toBe(200);
    const bankA = bankSearchRes.body.data.find((b) => b.name === 'Capital Hospital Blood Bank');
    expect(bankA.reportedUnits).toBe(6);
    expect(bankA.stockBadge).toBe('green');

    // Non-mock user & donor preserved!
    expect(await User.findById(realAuth.user.id)).toBeTruthy();
    expect(await Donor.findOne({ userId: realAuth.user.id })).toBeTruthy();
  });
});
