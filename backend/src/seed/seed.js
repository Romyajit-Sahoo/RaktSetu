const bcrypt = require('bcrypt');
const env = require('../config/env');
const { connectDB, disconnectDB, getDbStatus } = require('../config/db');
const logger = require('../utils/logger');
const { CONSENT_TYPES } = require('../utils/constants');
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
  ensureAllIndexes,
} = require('../models');

const hospitalsMock = require('./mock/hospitals.mock.json');
const bloodBanksMock = require('./mock/bloodbanks.mock.json');
const inventoryMock = require('./mock/inventory.mock.json');
const donorsMock = require('./mock/donors.mock.json');
const usersMock = require('./mock/users.mock.json');
const sampleRequestMock = require('./mock/sampleRequest.mock.json');

const SYNTHETIC_SEED_PASSWORD = 'Demo@1234';
const SYNTHETIC_STAFF_USERS = usersMock.filter((u) => u.role !== 'donor');
const SYNTHETIC_HOSPITALS = hospitalsMock;
const SYNTHETIC_BLOOD_BANKS = bloodBanksMock;
const SYNTHETIC_DONORS = donorsMock;

function minutesAgoDate(minutes) {
  return new Date(Date.now() - Number(minutes || 0) * 60 * 1000);
}

function parseCliScenario(argv = process.argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--scenario=')) {
      return arg.split('=')[1] === 'stock_available' ? 'stock_available' : 'no_stock';
    }
    if (arg === '--scenario' && argv[i + 1]) {
      return argv[i + 1] === 'stock_available' ? 'stock_available' : 'no_stock';
    }
  }
  return env.mockScenario;
}

/**
 * Idempotently populates CR-001 synthetic mock hospitals, blood banks, inventory,
 * donors, staff users, and consent records while preserving any non-mock records.
 */
async function seed({ scenario = env.mockScenario, resetMockRequests = false } = {}) {
  await ensureAllIndexes();

  if (resetMockRequests) {
    const mockReqIds = await BloodRequest.find({ isMock: true }).distinct('_id');
    if (mockReqIds.length > 0) {
      await Promise.all([
        DonorMatch.deleteMany({ requestId: { $in: mockReqIds } }),
        Notification.deleteMany({ requestId: { $in: mockReqIds } }),
        BloodRequest.deleteMany({ _id: { $in: mockReqIds } }),
      ]);
    }
  }

  const hospitalByCode = new Map();
  for (const h of hospitalsMock) {
    const doc = await Hospital.findOneAndUpdate(
      { mockCode: h.id },
      {
        $set: {
          mockCode: h.id,
          name: h.name,
          address: h.address || h.city,
          city: h.city,
          phone: h.phone || '',
          location: h.location,
          verified: Boolean(h.verified),
          isMock: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    hospitalByCode.set(h.id, doc);
  }

  const bankByCode = new Map();
  for (const b of bloodBanksMock) {
    const linkedHospital = b.hospitalId ? hospitalByCode.get(b.hospitalId) : null;
    const bankDoc = await BloodBank.findOneAndUpdate(
      { mockCode: b.id },
      {
        $set: {
          mockCode: b.id,
          name: b.name,
          address: b.address || b.area,
          city: b.city || b.area,
          phone: b.phone,
          location: b.location,
          hospitalId: linkedHospital ? linkedHospital._id : null,
          verified: Boolean(b.verified),
          isMock: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    bankByCode.set(b.id, bankDoc);
  }

  // Clear only mock inventory rows so switching between no_stock and stock_available is exact.
  await Inventory.deleteMany({ isMock: true });

  const resolvedScenario = scenario === 'stock_available' ? 'stock_available' : 'no_stock';
  const scenarioInventory = inventoryMock.map((item) => {
    if (
      resolvedScenario === 'stock_available' &&
      item.bloodBankId === 'b_a' &&
      item.bloodGroup === 'O+' &&
      item.component === 'prbc'
    ) {
      return { ...item, unitsAvailable: 6, updatedMinutesAgo: 15 };
    }
    return item;
  });

  let inventoryCount = 0;
  for (const item of scenarioInventory) {
    const bankDoc = bankByCode.get(item.bloodBankId);
    if (!bankDoc) continue;
    await Inventory.findOneAndUpdate(
      {
        bloodBankId: bankDoc._id,
        bloodGroup: item.bloodGroup,
        component: item.component,
      },
      {
        $set: {
          unitsAvailable: item.unitsAvailable,
          lastUpdated: minutesAgoDate(item.updatedMinutesAgo),
          isMock: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    inventoryCount += 1;
  }

  const defaultPasswordHash = await bcrypt.hash(SYNTHETIC_SEED_PASSWORD, 10);
  const userCredentialsByPhone = new Map(usersMock.map((u) => [u.phone, u]));

  for (const staff of SYNTHETIC_STAFF_USERS) {
    const hospital = staff.hospitalId ? hospitalByCode.get(staff.hospitalId) : null;
    const bloodBank = staff.bloodBankId ? bankByCode.get(staff.bloodBankId) : null;
    const passwordHash =
      staff.password === SYNTHETIC_SEED_PASSWORD
        ? defaultPasswordHash
        : await bcrypt.hash(staff.password, 10);

    await User.findOneAndUpdate(
      { phone: staff.phone },
      {
        $set: {
          name: staff.name,
          phone: staff.phone,
          role: staff.role,
          hospitalId: hospital ? hospital._id : null,
          bloodBankId: bloodBank ? bloodBank._id : null,
          status: 'approved',
          isMock: true,
        },
        $setOnInsert: {
          passwordHash,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  let consentRecordCount = 0;
  for (const donorData of donorsMock) {
    const mockUserEntry = userCredentialsByPhone.get(donorData.phone);
    const userDoc = await User.findOneAndUpdate(
      { phone: donorData.phone },
      {
        $set: {
          mockCode: donorData.id,
          name: mockUserEntry?.name || donorData.displayName,
          phone: donorData.phone,
          role: 'donor',
          status: 'approved',
          isMock: true,
        },
        $setOnInsert: {
          passwordHash: defaultPasswordHash,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    await Donor.findOneAndUpdate(
      { userId: userDoc._id },
      {
        $set: {
          mockCode: donorData.id,
          displayName: donorData.displayName,
          bloodGroup: donorData.bloodGroup,
          sex: donorData.sex || 'unspecified',
          generalArea: donorData.generalArea || '',
          location: donorData.location,
          consents: donorData.consents,
          lastDonationDate: donorData.lastDonationDate
            ? new Date(donorData.lastDonationDate)
            : null,
          availability: donorData.availability === 'available' || donorData.availability === true,
          status: 'active',
          isMock: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    for (const consentType of CONSENT_TYPES) {
      const granted = Boolean(donorData.consents[consentType]);
      const existing = await ConsentRecord.findOne({ subjectId: userDoc._id, type: consentType });
      if (!existing) {
        await ConsentRecord.create({
          subjectId: userDoc._id,
          type: consentType,
          granted,
          timestamp: new Date(),
          withdrawnAt: granted ? null : new Date(),
        });
        consentRecordCount += 1;
      }
    }
  }

  return {
    scenario: resolvedScenario,
    hospitals: hospitalsMock.length,
    bloodBanks: bloodBanksMock.length,
    inventoryItems: inventoryCount,
    donors: donorsMock.length,
    staffUsers: SYNTHETIC_STAFF_USERS.length,
    consentRecords: consentRecordCount,
  };
}

async function runSeedCLI() {
  const scenario = parseCliScenario();
  await connectDB();
  if (getDbStatus() !== 'connected') {
    logger.error('Cannot run seed: MongoDB is not connected. Set MONGODB_URI in .env.');
    process.exitCode = 1;
    return;
  }

  try {
    const summary = await seed({ scenario, resetMockRequests: true });
    logger.info({ summary }, 'Synthetic CR-001 seed completed');
  } finally {
    await disconnectDB();
  }
}

if (require.main === module) {
  runSeedCLI().catch((err) => {
    logger.error({ errMessage: err.message }, 'Seed script failed');
    process.exitCode = 1;
  });
}

module.exports = {
  seed,
  parseCliScenario,
  SYNTHETIC_HOSPITALS,
  SYNTHETIC_BLOOD_BANKS,
  SYNTHETIC_DONORS,
  SYNTHETIC_STAFF_USERS,
  SYNTHETIC_SEED_PASSWORD,
  SAMPLE_MOCK_REQUEST: sampleRequestMock,
};
