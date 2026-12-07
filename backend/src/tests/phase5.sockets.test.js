const http = require('http');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { io: ioClient } = require('socket.io-client');
const app = require('../../app');
const { initSocket } = require('../sockets');
const { setIO } = require('../config/socket');
const { User, Hospital, BloodRequest, AuditLog, ensureAllIndexes } = require('../models');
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

describe('Phase 5: Socket.IO Auth, Rooms, Events & Coordinator API', () => {
  test('Socket handshake refuses missing/invalid JWT and unknown trackingToken, accepts valid JWT and trackingToken, and blocks cross-hospital join', async () => {
    await seed();

    // 1. No auth
    const noAuthClient = connectClient({});
    await expect(waitForConnect(noAuthClient)).rejects.toThrow('UNAUTHENTICATED');
    noAuthClient.close();

    // 2. Invalid JWT
    const badJwtClient = connectClient({ token: 'not.a.valid.jwt' });
    await expect(waitForConnect(badJwtClient)).rejects.toThrow('UNAUTHENTICATED');
    badJwtClient.close();

    // 3. Unknown trackingToken
    const badTokenClient = connectClient({ trackingToken: 'unknown_tracking_token_999' });
    await expect(waitForConnect(badTokenClient)).rejects.toThrow('UNAUTHENTICATED');
    badTokenClient.close();

    // 4. Valid coordinator JWT connects and cannot join another hospital's room
    const coordAuth = await loginAs(SYNTHETIC_STAFF_USERS[1].phone);
    const coordClient = connectClient({ token: coordAuth.accessToken });
    await waitForConnect(coordClient);

    const otherHospitalId = new mongoose.Types.ObjectId().toString();
    const joinDenied = await new Promise((resolve) => {
      coordClient.emit('join', `hospital:${otherHospitalId}`, (ack) => resolve(ack));
    });
    expect(joinDenied).toEqual({ ok: false, code: 'FORBIDDEN' });

    const joinOwn = await new Promise((resolve) => {
      coordClient.emit('join', `hospital:${coordAuth.user.hospitalId}`, (ack) => resolve(ack));
    });
    expect(joinOwn).toEqual({ ok: true, room: `hospital:${coordAuth.user.hospitalId}` });

    coordClient.close();

    // 5. Valid trackingToken connects and cannot join hospital room
    const reqDoc = await BloodRequest.create({
      trackingToken: 'socket_patient_token_1234567890',
      bloodGroup: 'O+',
      component: 'prbc',
      units: 1,
      patientLocation: { type: 'Point', coordinates: [85.82, 20.29] },
      status: 'bank_search',
      contactPhone: '9600000001',
    });

    const patientClient = connectClient({ trackingToken: reqDoc.trackingToken });
    await waitForConnect(patientClient);

    const patientDenied = await new Promise((resolve) => {
      patientClient.emit('join', `hospital:${coordAuth.user.hospitalId}`, (ack) => resolve(ack));
    });
    expect(patientDenied).toEqual({ ok: false, code: 'FORBIDDEN' });

    patientClient.close();
  });

  test('request:created emits after DB write, and does NOT emit if DB write fails', async () => {
    await seed();
    const coordAuth = await loginAs(SYNTHETIC_STAFF_USERS[1].phone);
    const coordClient = connectClient({ token: coordAuth.accessToken });
    await waitForConnect(coordClient);

    const createdEvents = [];
    coordClient.on('request:created', (payload) => createdEvents.push(payload));

    // Spy failure on BloodRequest.create -> no socket event emitted
    const createSpy = jest
      .spyOn(BloodRequest, 'create')
      .mockRejectedValueOnce(new Error('Simulated DB write failure'));

    const failRes = await request(app)
      .post('/api/v1/requests')
      .send({
        bloodGroup: 'O+',
        component: 'prbc',
        units: 2,
        urgency: 'critical',
        hospital: { hospitalId: coordAuth.user.hospitalId },
        patientLocation: { type: 'Point', coordinates: [85.83, 20.28] },
        contactPhone: '9600000010',
      });

    expect(failRes.status).toBe(500);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(createdEvents.length).toBe(0);
    createSpy.mockRestore();

    // Real DB write -> request:created emitted to coordinator room
    const eventPromise = waitForEvent(coordClient, 'request:created');
    const okRes = await request(app)
      .post('/api/v1/requests')
      .send({
        bloodGroup: 'O+',
        component: 'prbc',
        units: 2,
        urgency: 'critical',
        hospital: { hospitalId: coordAuth.user.hospitalId },
        patientLocation: { type: 'Point', coordinates: [85.83, 20.28] },
        contactPhone: '9600000011',
      });

    expect(okRes.status).toBe(201);
    const eventPayload = await eventPromise;
    expect(eventPayload).toMatchObject({
      requestId: okRes.body.data.requestId,
      bloodGroup: 'O+',
      component: 'prbc',
      units: 2,
      urgency: 'critical',
      status: 'bank_search',
      reviewStatus: 'unreviewed',
    });

    coordClient.close();
  });

  test('Coordinator list, detail, verify, status update, cancel, hospital scoping, and live tracking events work end to end', async () => {
    await seed();
    const coordAuth = await loginAs(SYNTHETIC_STAFF_USERS[1].phone);
    const donorAuth = await loginAs(SYNTHETIC_DONORS[0].phone);

    // Create a second hospital + coordinator to test cross-hospital 403 enforcement
    const otherHospital = await Hospital.create({
      name: 'Other Synthetic Hospital',
      address: 'Cuttack',
      location: { type: 'Point', coordinates: [85.89, 20.47] },
      verified: true,
    });
    const otherCoordUser = await User.create({
      name: 'Other Coordinator',
      phone: '9600000202',
      passwordHash: (await User.findById(coordAuth.user.id).lean()).passwordHash,
      role: 'coordinator',
      hospitalId: otherHospital._id,
      status: 'approved',
    });
    const otherCoordAuth = await loginAs(otherCoordUser.phone);

    // Seed two requests with different urgencies for hospital 1
    const plannedReq = await BloodRequest.create({
      trackingToken: 'tok_planned_req_1234567890',
      bloodGroup: 'A+',
      component: 'whole_blood',
      units: 1,
      urgency: 'planned',
      hospitalId: coordAuth.user.hospitalId,
      hospitalName: 'AIIMS Bhubaneswar',
      patientLocation: { type: 'Point', coordinates: [85.82, 20.29] },
      status: 'bank_search',
      contactPhone: '9600000021',
    });

    const criticalReq = await BloodRequest.create({
      trackingToken: 'tok_critical_req_1234567890',
      bloodGroup: 'O+',
      component: 'prbc',
      units: 2,
      urgency: 'critical',
      hospitalId: coordAuth.user.hospitalId,
      hospitalName: 'AIIMS Bhubaneswar',
      patientLocation: { type: 'Point', coordinates: [85.82, 20.29] },
      status: 'bank_search',
      contactPhone: '9600000022',
    });

    // Donor rejected on GET /requests (403)
    const donorListRes = await request(app)
      .get('/api/v1/requests')
      .set('Authorization', `Bearer ${donorAuth.accessToken}`);
    expect(donorListRes.status).toBe(403);

    // Coordinator cannot request another hospitalId via query
    const crossListRes = await request(app)
      .get('/api/v1/requests')
      .query({ hospitalId: otherHospital._id.toString() })
      .set('Authorization', `Bearer ${coordAuth.accessToken}`);
    expect(crossListRes.status).toBe(403);

    // Coordinator GET /requests returns urgency-sorted list (critical before planned) + summary
    const listRes = await request(app)
      .get('/api/v1/requests')
      .set('Authorization', `Bearer ${coordAuth.accessToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items.length).toBe(2);
    expect(listRes.body.data.items[0].requestId).toBe(criticalReq._id.toString());
    expect(listRes.body.data.items[1].requestId).toBe(plannedReq._id.toString());
    expect(listRes.body.data.summary.needsVerification).toBe(2);

    // Other hospital coordinator blocked from viewing detail or verifying (403)
    const crossDetailRes = await request(app)
      .get(`/api/v1/requests/${criticalReq._id}/detail`)
      .set('Authorization', `Bearer ${otherCoordAuth.accessToken}`);
    expect(crossDetailRes.status).toBe(403);

    const crossVerifyRes = await request(app)
      .post(`/api/v1/requests/${criticalReq._id}/verify`)
      .set('Authorization', `Bearer ${otherCoordAuth.accessToken}`);
    expect(crossVerifyRes.status).toBe(403);

    // Patient tracking socket listens for request:verified and status:changed
    const patientClient = connectClient({ trackingToken: criticalReq.trackingToken });
    await waitForConnect(patientClient);

    const verifiedPromise = waitForEvent(patientClient, 'request:verified');
    const statusChangedPromise = waitForEvent(patientClient, 'status:changed');

    const verifyRes = await request(app)
      .post(`/api/v1/requests/${criticalReq._id}/verify`)
      .set('Authorization', `Bearer ${coordAuth.accessToken}`);
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.reviewStatus).toBe('reviewed');

    expect(await verifiedPromise).toEqual({ status: 'bank_search', reviewStatus: 'reviewed' });
    expect(await statusChangedPromise).toMatchObject({
      requestId: criticalReq._id.toString(),
      status: 'bank_search',
      reviewStatus: 'reviewed',
    });

    // Invalid transition (bank_search -> closed) returns 409 CONFLICT
    const invalidStatusRes = await request(app)
      .patch(`/api/v1/requests/${criticalReq._id}/status`)
      .set('Authorization', `Bearer ${coordAuth.accessToken}`)
      .send({ status: 'closed' });
    expect(invalidStatusRes.status).toBe(409);
    expect(invalidStatusRes.body.error.code).toBe('CONFLICT');

    // Valid transition (bank_search -> hospital_coordination) emits status:changed and writes AuditLog
    const nextStatusPromise = waitForEvent(patientClient, 'status:changed');
    const validStatusRes = await request(app)
      .patch(`/api/v1/requests/${criticalReq._id}/status`)
      .set('Authorization', `Bearer ${coordAuth.accessToken}`)
      .send({ status: 'hospital_coordination', note: 'Checking nearby units' });
    expect(validStatusRes.status).toBe(200);
    expect(validStatusRes.body.data.status).toBe('hospital_coordination');

    expect(await nextStatusPromise).toMatchObject({
      requestId: criticalReq._id.toString(),
      status: 'hospital_coordination',
    });

    // Coordinator detail includes bankResults and AuditLog timeline
    const detailRes = await request(app)
      .get(`/api/v1/requests/${criticalReq._id}/detail`)
      .set('Authorization', `Bearer ${coordAuth.accessToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.contactPhone).toBe('9600000022');
    expect(Array.isArray(detailRes.body.data.bankResults)).toBe(true);
    expect(detailRes.body.data.timeline.map((e) => e.action)).toEqual([
      'request.reviewed',
      'request.status_changed',
    ]);

    const auditCount = await AuditLog.countDocuments({ entityId: criticalReq._id.toString() });
    expect(auditCount).toBe(2);

    // Tracking token holder can cancel plannedReq
    const badCancelRes = await request(app)
      .post(`/api/v1/requests/${plannedReq._id}/cancel`)
      .set('x-tracking-token', 'wrong_token_12345678')
      .send({ reason: 'Test' });
    expect(badCancelRes.status).toBe(403);

    const cancelRes = await request(app)
      .post(`/api/v1/requests/${plannedReq._id}/cancel`)
      .set('x-tracking-token', plannedReq.trackingToken)
      .send({ reason: 'Found alternative support' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('cancelled');

    patientClient.close();
  });
});
