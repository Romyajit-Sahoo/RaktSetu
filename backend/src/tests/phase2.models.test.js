const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const {
  User,
  Hospital,
  BloodBank,
  Donor,
  ConsentRecord,
  Inventory,
  BloodRequest,
  DonorMatch,
  Notification,
  Upload,
  AuditLog,
  ensureAllIndexes,
} = require('../models');
const { logAudit } = require('../services/audit.service');
const { seed } = require('../seed/seed');
const { findNearbyBloodBanks } = require('../utils/geo');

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

describe('Phase 2: Models, Indexes, Audit, Seed & Geo', () => {
  test('Schema validation rejects invalid bloodGroup, status, and GeoJSON location', async () => {
    await expect(
      Hospital.create({
        name: 'Bad Location Hospital',
        address: 'Nowhere',
        location: { type: 'Point', coordinates: [210, 20] },
      })
    ).rejects.toThrow();

    await expect(
      BloodBank.create({
        name: 'Wrong Geo Type Bank',
        address: 'Area 1',
        phone: '0674-0000999',
        location: { type: 'Polygon', coordinates: [85.82, 20.29] },
      })
    ).rejects.toThrow();

    await expect(
      User.create({
        name: 'Test Coordinator',
        phone: '9000000999',
        passwordHash: 'hashed',
        role: 'coordinator',
        status: 'invalid_status',
      })
    ).rejects.toThrow();

    const user = await User.create({
      name: 'Test Donor',
      phone: '9000000998',
      passwordHash: 'hashed',
      role: 'donor',
      status: 'approved',
    });

    await expect(
      Donor.create({
        userId: user._id,
        bloodGroup: 'X+',
        location: { type: 'Point', coordinates: [85.82, 20.29] },
      })
    ).rejects.toThrow();

    await expect(
      BloodRequest.create({
        trackingToken: 'tok_invalid_status_1234567890',
        bloodGroup: 'O+',
        component: 'prbc',
        units: 2,
        patientLocation: { type: 'Point', coordinates: [85.82, 20.29] },
        status: 'made_up_status',
        contactPhone: '9000000997',
      })
    ).rejects.toThrow();
  });

  test('Unique indexes and remaining operational models validate cleanly', async () => {
    const bank = await BloodBank.create({
      name: 'Synthetic Bank',
      address: 'Bhubaneswar',
      phone: '0674-0000888',
      location: { type: 'Point', coordinates: [85.82, 20.29] },
      verified: true,
    });

    await Inventory.create({
      bloodBankId: bank._id,
      bloodGroup: 'O+',
      component: 'prbc',
      unitsAvailable: 3,
    });

    await expect(
      Inventory.create({
        bloodBankId: bank._id,
        bloodGroup: 'O+',
        component: 'prbc',
        unitsAvailable: 5,
      })
    ).rejects.toThrow();

    const reqDoc = await BloodRequest.create({
      trackingToken: 'tok_unique_abcdef1234567890',
      bloodGroup: 'O+',
      component: 'prbc',
      units: 2,
      urgency: 'critical',
      hospitalName: 'Synthetic Hospital',
      patientLocation: { type: 'Point', coordinates: [86.42, 20.5] },
      hospitalLocation: { type: 'Point', coordinates: [85.77, 20.23] },
      status: 'bank_search',
      createdVia: 'helper',
      submittedBy: {
        type: 'helper',
        helperName: 'Synthetic ASHA',
        helperRole: 'ASHA worker',
        patientAgreed: true,
      },
      contactPhone: '9000000777',
      language: 'or',
    });

    expect(reqDoc.patientLocation.coordinates).toEqual([86.42, 20.5]);
    expect(reqDoc.hospitalLocation.coordinates).toEqual([85.77, 20.23]);

    await expect(
      BloodRequest.create({
        trackingToken: 'tok_unique_abcdef1234567890',
        bloodGroup: 'A+',
        component: 'whole_blood',
        units: 1,
        patientLocation: { type: 'Point', coordinates: [85.8, 20.2] },
        contactPhone: '9000000776',
      })
    ).rejects.toThrow();

    const donorUser = await User.create({
      name: 'Donor Match User',
      phone: '9000000775',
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

    const match = await DonorMatch.create({
      requestId: reqDoc._id,
      donorId: donor._id,
      status: 'notified',
    });
    expect(match.status).toBe('notified');

    const notification = await Notification.create({
      type: 'web_push',
      recipient: donorUser._id,
      requestId: reqDoc._id,
      status: 'sent',
      sentAt: new Date(),
    });
    expect(notification.status).toBe('sent');

    const upload = await Upload.create({
      requestId: reqDoc._id,
      privatePath: 'uploads/private/synthetic-slip.jpg',
      type: 'slip_photo',
      deleteAfter: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    expect(upload.type).toBe('slip_photo');
  });

  test('Expected 2dsphere, unique, compound, and audit indexes are created', async () => {
    const [hospitalIdx, bankIdx, donorIdx, inventoryIdx, requestIdx, auditIdx] = await Promise.all([
      Hospital.collection.indexes(),
      BloodBank.collection.indexes(),
      Donor.collection.indexes(),
      Inventory.collection.indexes(),
      BloodRequest.collection.indexes(),
      AuditLog.collection.indexes(),
    ]);

    expect(hospitalIdx.some((i) => i.key.location === '2dsphere')).toBe(true);
    expect(bankIdx.some((i) => i.key.location === '2dsphere')).toBe(true);
    expect(donorIdx.some((i) => i.key.location === '2dsphere')).toBe(true);

    expect(
      inventoryIdx.some(
        (i) =>
          i.unique && i.key.bloodBankId === 1 && i.key.bloodGroup === 1 && i.key.component === 1
      )
    ).toBe(true);

    expect(requestIdx.some((i) => i.unique && i.key.trackingToken === 1)).toBe(true);
    expect(requestIdx.some((i) => i.key.patientLocation === '2dsphere')).toBe(true);
    expect(requestIdx.some((i) => i.key.hospitalLocation === '2dsphere')).toBe(true);

    expect(auditIdx.some((i) => i.key.entityId === 1 && i.key.timestamp === -1)).toBe(true);
  });

  test('audit.service.js writes structured audit entries', async () => {
    const entry = await logAudit({
      actor: 'u_coord_1',
      role: 'coordinator',
      action: 'request.verified',
      entity: 'bloodrequest',
      entityId: 'req_123',
      before: { status: 'awaiting_verification' },
      after: { status: 'verified' },
    });

    expect(entry.actor).toBe('u_coord_1');
    expect(entry.role).toBe('coordinator');
    expect(entry.action).toBe('request.verified');
    expect(entry.entity).toBe('bloodrequest');
    expect(entry.entityId).toBe('req_123');
    expect(entry.before).toEqual({ status: 'awaiting_verification' });
    expect(entry.after).toEqual({ status: 'verified' });
    expect(entry.timestamp).toBeInstanceOf(Date);
  });

  test('seed() is idempotent and populates synthetic Bhubaneswar/Cuttack data', async () => {
    const first = await seed();
    expect(first.hospitals).toBe(3);
    expect(first.bloodBanks).toBe(6);
    expect(first.donors).toBe(12);
    expect(first.inventoryItems).toBe(14);

    const second = await seed();
    expect(second.consentRecords).toBe(0);

    expect(await Hospital.countDocuments()).toBe(3);
    expect(await BloodBank.countDocuments()).toBe(6);
    expect(await Donor.countDocuments()).toBe(12);
    expect(await ConsentRecord.countDocuments()).toBe(36);
  });

  test('geo.js returns nearby blood banks sorted nearest-first by distanceKm', async () => {
    await seed();

    // Query near Capital Hospital Blood Bank [85.825, 20.27] within 50 km
    const results = await findNearbyBloodBanks({
      lng: 85.825,
      lat: 20.27,
      maxDistanceKm: 50,
    });

    expect(results.length).toBe(6);
    expect(results[0].name).toBe('Capital Hospital Blood Bank');
    expect(results[0].distanceKm).toBe(0);
    expect(results[results.length - 1].name).toBe('SCB Medical College Blood Bank');

    for (let i = 1; i < results.length; i += 1) {
      expect(results[i].distanceKm).toBeGreaterThanOrEqual(results[i - 1].distanceKm);
    }

    await expect(findNearbyBloodBanks({ lng: 999, lat: 20 })).rejects.toThrow(
      'Valid longitude and latitude are required'
    );
  });
});
