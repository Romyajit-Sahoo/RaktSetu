const BloodBank = require('../models/bloodBank.model');
const Inventory = require('../models/inventory.model');
const BloodRequest = require('../models/bloodRequest.model');
const { AppError } = require('../middleware/error.middleware');
const { emitToRoom } = require('../config/socket');
const { logAudit } = require('./audit.service');
const { computeStockBadge } = require('./bloodBankSearch.service');
const { BLOOD_GROUPS, COMPONENTS } = require('../utils/constants');

function assertBloodBankStaff(user, targetBankId = null) {
  if (!user?.bloodBankId) {
    throw new AppError(403, 'FORBIDDEN', 'Staff account is not linked to a blood bank');
  }
  if (targetBankId && user.bloodBankId !== targetBankId) {
    throw new AppError(403, 'FORBIDDEN', 'Cannot modify inventory for another blood bank');
  }
}

/**
 * Returns the logged-in blood bank staff member's blood bank, full inventory grid,
 * and open nearby requests asking about blood stock.
 */
async function getMyBloodBankDashboard(user) {
  assertBloodBankStaff(user);

  const bloodBank = await BloodBank.findById(user.bloodBankId).lean();
  if (!bloodBank) {
    throw new AppError(404, 'NOT_FOUND', 'Blood bank not found');
  }

  const inventoryRows = await Inventory.find({ bloodBankId: bloodBank._id }).lean();
  const rowMap = new Map(inventoryRows.map((row) => [`${row.bloodGroup}:${row.component}`, row]));

  const grid = [];
  for (const bloodGroup of BLOOD_GROUPS) {
    for (const component of COMPONENTS) {
      const existing = rowMap.get(`${bloodGroup}:${component}`);
      const unitsAvailable = existing ? existing.unitsAvailable : 0;
      const lastUpdated = existing?.lastUpdated
        ? new Date(existing.lastUpdated).toISOString()
        : null;
      grid.push({
        bloodGroup,
        component,
        unitsAvailable,
        lastUpdated,
        stockBadge: computeStockBadge({ reportedUnits: unitsAvailable, lastUpdated }),
      });
    }
  }

  const openStatuses = ['submitted', 'bank_search', 'donor_search'];
  const nearbyRequests = await BloodRequest.find({
    status: { $in: openStatuses },
    patientLocation: {
      $near: {
        $geometry: bloodBank.location,
        $maxDistance: 40000,
      },
    },
  })
    .limit(20)
    .select('bloodGroup component units urgency hospitalName status createdAt')
    .lean();

  const incomingRequests = nearbyRequests.map((reqDoc) => ({
    requestId: reqDoc._id.toString(),
    bloodGroup: reqDoc.bloodGroup,
    component: reqDoc.component,
    units: reqDoc.units,
    urgency: reqDoc.urgency,
    hospitalName: reqDoc.hospitalName || '',
    status: reqDoc.status,
    createdAt: reqDoc.createdAt ? new Date(reqDoc.createdAt).toISOString() : null,
  }));

  return {
    bloodBank: {
      bloodBankId: bloodBank._id.toString(),
      name: bloodBank.name,
      address: bloodBank.address,
      city: bloodBank.city,
      phone: bloodBank.phone,
      verified: bloodBank.verified,
    },
    inventory: grid,
    incomingRequests,
  };
}

/**
 * Updates or creates an inventory row, records server lastUpdated, writes AuditLog,
 * and emits inventory:updated to the blood bank room.
 */
async function updateInventoryItem(user, { bloodBankId, bloodGroup, component, unitsAvailable }) {
  assertBloodBankStaff(user, bloodBankId);

  const bankExists = await BloodBank.exists({ _id: bloodBankId });
  if (!bankExists) {
    throw new AppError(404, 'NOT_FOUND', 'Blood bank not found');
  }

  const prev = await Inventory.findOne({ bloodBankId, bloodGroup, component }).lean();
  const now = new Date();

  const updated = await Inventory.findOneAndUpdate(
    { bloodBankId, bloodGroup, component },
    {
      $set: {
        unitsAvailable,
        lastUpdated: now,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  await logAudit({
    actor: user.id,
    role: user.role,
    action: 'inventory.updated',
    entity: 'inventory',
    entityId: updated._id.toString(),
    before: prev ? { unitsAvailable: prev.unitsAvailable } : null,
    after: { bloodBankId, bloodGroup, component, unitsAvailable: updated.unitsAvailable },
  });

  const payload = {
    bloodBankId,
    bloodGroup,
    component,
    unitsAvailable: updated.unitsAvailable,
    lastUpdated: updated.lastUpdated.toISOString(),
    stockBadge: computeStockBadge({
      reportedUnits: updated.unitsAvailable,
      lastUpdated: updated.lastUpdated,
    }),
  };

  emitToRoom(`bloodbank:${bloodBankId}`, 'inventory:updated', payload);

  return payload;
}

/**
 * Allows blood bank staff to confirm availability for a specific request (T6.11),
 * writing an AuditLog entry on the request so coordinators see it in the timeline.
 */
async function confirmAvailabilityForRequest(user, requestId, { available, unitsAvailable, note }) {
  assertBloodBankStaff(user);

  const [bloodBank, requestDoc] = await Promise.all([
    BloodBank.findById(user.bloodBankId).lean(),
    BloodRequest.findById(requestId),
  ]);

  if (!bloodBank) {
    throw new AppError(404, 'NOT_FOUND', 'Blood bank not found');
  }
  if (!requestDoc) {
    throw new AppError(404, 'NOT_FOUND', 'Blood request not found');
  }

  const now = new Date();
  if (
    available &&
    typeof unitsAvailable === 'number' &&
    BLOOD_GROUPS.includes(requestDoc.bloodGroup) &&
    COMPONENTS.includes(requestDoc.component)
  ) {
    await Inventory.findOneAndUpdate(
      {
        bloodBankId: bloodBank._id,
        bloodGroup: requestDoc.bloodGroup,
        component: requestDoc.component,
      },
      { $set: { unitsAvailable, lastUpdated: now } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  await logAudit({
    actor: user.id,
    role: user.role,
    action: 'bloodbank.availability_confirmed',
    entity: 'bloodrequest',
    entityId: requestDoc._id.toString(),
    before: null,
    after: {
      bloodBankId: bloodBank._id.toString(),
      bloodBankName: bloodBank.name,
      available,
      ...(typeof unitsAvailable === 'number' ? { unitsAvailable } : {}),
      ...(note ? { note } : {}),
    },
  });

  if (requestDoc.hospitalId) {
    emitToRoom(`hospital:${requestDoc.hospitalId.toString()}`, 'status:changed', {
      requestId: requestDoc._id.toString(),
      status: requestDoc.status,
      updatedAt: now.toISOString(),
    });
  }

  emitToRoom(`bloodbank:${bloodBank._id.toString()}`, 'inventory:updated', {
    bloodBankId: bloodBank._id.toString(),
    bloodGroup: requestDoc.bloodGroup,
    component: requestDoc.component,
    unitsAvailable: typeof unitsAvailable === 'number' ? unitsAvailable : undefined,
    confirmedRequestId: requestDoc._id.toString(),
    available,
    lastUpdated: now.toISOString(),
  });

  return {
    requestId: requestDoc._id.toString(),
    bloodBankId: bloodBank._id.toString(),
    available,
    confirmedAt: now.toISOString(),
  };
}

module.exports = {
  getMyBloodBankDashboard,
  updateInventoryItem,
  confirmAvailabilityForRequest,
};
