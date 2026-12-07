const http = require('http');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { io: ioClient } = require('socket.io-client');
const app = require('../../app');
const { initSocket } = require('../sockets');
const { setIO } = require('../config/socket');
const {
  Donor,
  ConsentRecord,
  BloodRequest,
  BloodBank,
  Inventory,
  AuditLog,
  ensureAllIndexes,
} = require('../models');
const { findPotentialDonors, isDonorDeferralEligible } = require('../services/matching.service');
const { clearMockTimers } = require('../services/mockAutoResponder.service');
const {
  seed,
  SYNTHETIC_STAFF_USERS,
  SYNTHETIC_DONORS,
  SYNTHETIC_SEED_PASSWORD,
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

describe('Phase 6: Donors, Matching, Consent, Notifications & Blood Bank Dashboard', () => {
  test('Matching service filters by compatibility, proximity, consent, deferral interval, and availability', async () => {
    await seed();

    // Unit check on deferral filter
    expect(isDonorDeferralEligible({ lastDonationDate: null, sex: 'male' })).toBe(true);
    const recentDate = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000);
    expect(isDonorDeferralEligible({ lastDonationDate: recentDate, sex: 'male' })).toBe(false);
    const oldDate = new Date(Date.now() - 130 * 24 * 60 * 60 * 1000);
    expect(isDonorDeferralEligible({ lastDonationDate: oldDate, sex: 'female' })).toBe(true);

    // O+ PRBC around Bhubaneswar [85.825, 20.26] within 30 km:
    // d_01 (O+), d_02 (O+), d_03 (O-), d_06 (O+, ~23km), d_10 (O+) -> IN
    // d_05 (17d deferral), d_08 (no location consent), d_09 (unavailable), d_11 (no notif consent) -> OUT
    const oPlusMatches = await findPotentialDonors({
      bloodGroup: 'O+',
      component: 'prbc',
      coordinates: [85.825, 20.26],
      radiusKm: 30,
      now: new Date('2026-12-07T00:00:00Z'),
    });
    const matchedGroups = oPlusMatches.map((d) => d.bloodGroup).sort();
    expect(matchedGroups).toEqual(['O+', 'O+', 'O+', 'O+', 'O-']);

    // Plasma reverse compatibility: O+ plasma can receive from B+ (d_07)
    const plasmaMatches = await findPotentialDonors({
      bloodGroup: 'O+',
      component: 'plasma',
      coordinates: [85.825, 20.26],
      radiusKm: 35,
      now: new Date('2026-12-07T00:00:00Z'),
    });
    expect(plasmaMatches.some((d) => d.bloodGroup === 'B+')).toBe(true);

    // Unknown bloodGroup returns empty without guessing
    const unknownMatches = await findPotentialDonors({
      bloodGroup: 'unknown',
      component: 'prbc',
      coordinates: [85.825, 20.26],
    });
    expect(unknownMatches).toEqual([]);
  });

  test('Donor registration records 3 consents, withdrawal removes from matching immediately', async () => {
    await seed();

    // Register a fresh donor user and log in
    const regUser = await request(app).post('/api/v1/auth/register').send({
      name: 'Synthetic New Donor',
      phone: '9777000011',
      password: SYNTHETIC_SEED_PASSWORD,
      role: 'donor',
    });
    expect(regUser.status).toBe(201);
    const donorAuth = await loginAs('9777000011');

    // Register donor profile with all 3 consents
    const regProfile = await request(app)
      .post('/api/v1/donors/register')
      .set('Authorization', `Bearer ${donorAuth.accessToken}`)
      .send({
        bloodGroup: 'AB+',
        sex: 'male',
        location: { type: 'Point', coordinates: [85.83, 20.27] },
        generalArea: 'Jaydev Vihar, Bhubaneswar',
        lastDonationDate: null,
        consents: { contact: true, location: true, notifications: true },
      });
    expect(regProfile.status).toBe(201);
    expect(regProfile.body.data.bloodGroup).toBe('AB+');

    const consentCount = await ConsentRecord.countDocuments({ subjectId: donorAuth.user.id });
    expect(consentCount).toBe(3);

    // Appears in AB+ matching
    const beforeWithdraw = await findPotentialDonors({
      bloodGroup: 'AB+',
      component: 'prbc',
      coordinates: [85.83, 20.27],
      radiusKm: 10,
    });
    expect(beforeWithdraw.some((d) => d.userId.toString() === donorAuth.user.id)).toBe(true);

    // Withdraw location consent
    const withdrawRes = await request(app)
      .patch('/api/v1/donors/consent')
      .set('Authorization', `Bearer ${donorAuth.accessToken}`)
      .send({ location: false });
    expect(withdrawRes.status).toBe(200);
    expect(withdrawRes.body.data.consents.location).toBe(false);

    // Immediately excluded from matching and audited
    const afterWithdraw = await findPotentialDonors({
      bloodGroup: 'AB+',
      component: 'prbc',
      coordinates: [85.83, 20.27],
      radiusKm: 10,
    });
    expect(afterWithdraw.some((d) => d.userId.toString() === donorAuth.user.id)).toBe(false);

    const auditEntry = await AuditLog.findOne({
      actor: donorAuth.user.id,
      action: 'donor.consent_updated',
    }).lean();
    expect(auditEntry).toBeTruthy();
  });

  test('Patient-triggered donor alerts send min data; donor response reaches coordinator and tracking safely', async () => {
    await seed();

    // Remove O- inventory so stock is not confirmed (red)
    await Inventory.deleteMany({ bloodGroup: 'O-' });

    const coordAuth = await loginAs(SYNTHETIC_STAFF_USERS[1].phone);
    // d_03 (Priya M., 9000000003) has bloodGroup O- and all consents true
    const donor03Auth = await loginAs(SYNTHETIC_DONORS[2].phone);
    const donor03Profile = await Donor.findOne({ userId: donor03Auth.user.id }).lean();

    const reqDoc = await BloodRequest.create({
      trackingToken: 'tok_phase6_donor_flow_123456',
      bloodGroup: 'O-',
      component: 'prbc',
      units: 2,
      urgency: 'critical',
      hospitalId: coordAuth.user.hospitalId,
      hospitalName: 'AIIMS Bhubaneswar',
      patientLocation: { type: 'Point', coordinates: [85.825, 20.26] },
      hospitalLocation: { type: 'Point', coordinates: [85.7746, 20.2318] },
      status: 'bank_search',
      contactPhone: '9600000999',
    });

    const coordSocket = connectClient({ token: coordAuth.accessToken });
    const donorSocket = connectClient({ token: donor03Auth.accessToken });
    const patientSocket = connectClient({ trackingToken: reqDoc.trackingToken });
    await Promise.all([
      waitForConnect(coordSocket),
      waitForConnect(donorSocket),
      waitForConnect(patientSocket),
    ]);

    const donorAlertPromise = waitForEvent(donorSocket, 'donor:alert');
    const alertRes = await request(app).post(
      `/api/v1/requests/${reqDoc.trackingToken}/donor-alerts`
    );

    expect(alertRes.status).toBe(200);
    expect(alertRes.body.data.wave).toBe(1);
    expect(alertRes.body.data.alertedCount).toBeGreaterThanOrEqual(1);

    // Donor alert contains ONLY minimum data (no patient phone, no patient name)
    const alertPayload = await donorAlertPromise;
    expect(alertPayload).toMatchObject({
      requestRef: reqDoc._id.toString(),
      bloodGroup: 'O-',
      component: 'prbc',
      area: 'AIIMS Bhubaneswar',
      unreviewed: true,
    });
    expect(JSON.stringify(alertPayload)).not.toContain('9600000999');

    // Donor saves push subscription
    const pushRes = await request(app)
      .post('/api/v1/donors/push-subscription')
      .set('Authorization', `Bearer ${donor03Auth.accessToken}`)
      .send({
        subscription: {
          endpoint: 'https://push.example.test/sub/1',
          keys: { p256dh: 'synthetic_p256dh', auth: 'synthetic_auth' },
        },
      });
    expect(pushRes.status).toBe(200);

    // Donor responds "willing" -> coordinator receives donor:responded, patient sees count 1 with no donor phone
    const respondedPromise = waitForEvent(coordSocket, 'donor:responded');
    const patientStatusPromise = waitForEvent(patientSocket, 'status:changed');

    const replyRes = await request(app)
      .post(`/api/v1/donors/${donor03Profile._id}/response`)
      .set('Authorization', `Bearer ${donor03Auth.accessToken}`)
      .send({ requestRef: reqDoc._id.toString(), response: 'willing' });
    expect(replyRes.status).toBe(200);
    expect(replyRes.body.data.status).toBe('willing');

    expect(await respondedPromise).toEqual({
      requestId: reqDoc._id.toString(),
      donorId: donor03Profile._id.toString(),
      response: 'willing',
    });
    expect(await patientStatusPromise).toMatchObject({ status: 'donor_responded' });

    // Patient tracking endpoint has willingDonorCount=1 and NEVER exposes donor phones
    const trackRes = await request(app).get(`/api/v1/requests/${reqDoc.trackingToken}`);
    expect(trackRes.status).toBe(200);
    expect(trackRes.body.data.willingDonorCount).toBe(1);
    expect(JSON.stringify(trackRes.body.data)).not.toContain(SYNTHETIC_DONORS[2].phone);

    // Coordinator matches endpoint DOES expose potential donor phone for tap-to-call
    const matchesRes = await request(app)
      .get(`/api/v1/donors/matches/${reqDoc._id}`)
      .set('Authorization', `Bearer ${coordAuth.accessToken}`);
    expect(matchesRes.status).toBe(200);
    expect(matchesRes.body.data.length).toBe(1);
    expect(matchesRes.body.data[0]).toMatchObject({
      donorId: donor03Profile._id.toString(),
      bloodGroup: 'O-',
      status: 'willing',
      phone: SYNTHETIC_DONORS[2].phone,
      isPotentialDonorOnly: true,
    });

    // Donor cannot access coordinator matches endpoint (403)
    const donorForbidden = await request(app)
      .get(`/api/v1/donors/matches/${reqDoc._id}`)
      .set('Authorization', `Bearer ${donor03Auth.accessToken}`);
    expect(donorForbidden.status).toBe(403);

    // If donor withdraws contact consent, coordinator matches excludes them immediately
    await request(app)
      .patch('/api/v1/donors/consent')
      .set('Authorization', `Bearer ${donor03Auth.accessToken}`)
      .send({ contact: false });

    const matchesAfterWithdraw = await request(app)
      .get(`/api/v1/donors/matches/${reqDoc._id}`)
      .set('Authorization', `Bearer ${coordAuth.accessToken}`);
    expect(matchesAfterWithdraw.status).toBe(200);
    expect(matchesAfterWithdraw.body.data).toEqual([]);

    coordSocket.close();
    donorSocket.close();
    patientSocket.close();
  });

  test('Blood bank staff can view dashboard, update inventory with server timestamp + socket event, and confirm availability', async () => {
    await seed();

    const bankAuth = await loginAs(SYNTHETIC_STAFF_USERS[2].phone);
    const coordAuth = await loginAs(SYNTHETIC_STAFF_USERS[1].phone);
    const otherBank = await BloodBank.findOne({ phone: '0674-0000002' }).lean();

    const reqDoc = await BloodRequest.create({
      trackingToken: 'tok_phase6_bank_confirm_1234',
      bloodGroup: 'AB-',
      component: 'plasma',
      units: 1,
      urgency: 'urgent',
      hospitalId: coordAuth.user.hospitalId,
      hospitalName: 'AIIMS Bhubaneswar',
      patientLocation: { type: 'Point', coordinates: [85.825, 20.26] },
      status: 'bank_search',
      contactPhone: '9600000888',
    });

    const bankSocket = connectClient({ token: bankAuth.accessToken });
    await waitForConnect(bankSocket);

    const mineRes = await request(app)
      .get('/api/v1/bloodbanks/mine')
      .set('Authorization', `Bearer ${bankAuth.accessToken}`);
    expect(mineRes.status).toBe(200);
    expect(mineRes.body.data.bloodBank.bloodBankId).toBe(bankAuth.user.bloodBankId);
    expect(mineRes.body.data.inventory.length).toBe(32);
    expect(
      mineRes.body.data.incomingRequests.some((r) => r.requestId === reqDoc._id.toString())
    ).toBe(true);

    // Cross-bank update blocked (403)
    const crossUpdateRes = await request(app)
      .put('/api/v1/inventory')
      .set('Authorization', `Bearer ${bankAuth.accessToken}`)
      .send({
        bloodBankId: otherBank._id.toString(),
        bloodGroup: 'O+',
        component: 'prbc',
        unitsAvailable: 10,
      });
    expect(crossUpdateRes.status).toBe(403);

    // Own-bank inventory update succeeds and emits inventory:updated
    const invEventPromise = waitForEvent(bankSocket, 'inventory:updated');
    const updateRes = await request(app)
      .put('/api/v1/inventory')
      .set('Authorization', `Bearer ${bankAuth.accessToken}`)
      .send({
        bloodBankId: bankAuth.user.bloodBankId,
        bloodGroup: 'AB-',
        component: 'plasma',
        unitsAvailable: 4,
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.unitsAvailable).toBe(4);
    expect(updateRes.body.data.stockBadge).toBe('green');
    expect(updateRes.body.data.lastUpdated).toBeTruthy();

    expect(await invEventPromise).toMatchObject({
      bloodBankId: bankAuth.user.bloodBankId,
      bloodGroup: 'AB-',
      component: 'plasma',
      unitsAvailable: 4,
    });

    // Confirm availability for request -> writes AuditLog visible in coordinator detail timeline
    const confirmRes = await request(app)
      .post(`/api/v1/bloodbanks/requests/${reqDoc._id}/confirm`)
      .set('Authorization', `Bearer ${bankAuth.accessToken}`)
      .send({ available: true, unitsAvailable: 2, note: 'Reserved for 2 hours' });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.available).toBe(true);

    const detailRes = await request(app)
      .get(`/api/v1/requests/${reqDoc._id}/detail`)
      .set('Authorization', `Bearer ${coordAuth.accessToken}`);
    expect(detailRes.status).toBe(200);
    expect(
      detailRes.body.data.timeline.some((e) => e.action === 'bloodbank.availability_confirmed')
    ).toBe(true);

    bankSocket.close();
  });
});
