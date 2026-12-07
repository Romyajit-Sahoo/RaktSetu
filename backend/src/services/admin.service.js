const User = require('../models/user.model');
const Hospital = require('../models/hospital.model');
const BloodBank = require('../models/bloodBank.model');
const AuditLog = require('../models/auditLog.model');
const { AppError } = require('../middleware/error.middleware');
const { logAudit } = require('./audit.service');

/**
 * Lists hospitals, blood banks, and staff users awaiting admin approval.
 */
async function listPendingApprovals() {
  const [users, hospitals, bloodBanks] = await Promise.all([
    User.find({ status: 'pending' })
      .select('_id name role hospitalId bloodBankId status createdAt')
      .sort({ createdAt: 1 })
      .lean(),
    Hospital.find({ verified: false })
      .select('_id name address city verified createdAt')
      .sort({ createdAt: 1 })
      .lean(),
    BloodBank.find({ verified: false })
      .select('_id name address city verified createdAt')
      .sort({ createdAt: 1 })
      .lean(),
  ]);

  return {
    users: users.map((u) => ({
      id: u._id.toString(),
      entityType: 'user',
      name: u.name,
      role: u.role,
      status: u.status,
      createdAt: u.createdAt ? new Date(u.createdAt).toISOString() : null,
    })),
    hospitals: hospitals.map((h) => ({
      id: h._id.toString(),
      entityType: 'hospital',
      name: h.name,
      city: h.city,
      address: h.address,
      verified: h.verified,
      createdAt: h.createdAt ? new Date(h.createdAt).toISOString() : null,
    })),
    bloodBanks: bloodBanks.map((b) => ({
      id: b._id.toString(),
      entityType: 'bloodbank',
      name: b.name,
      city: b.city,
      address: b.address,
      verified: b.verified,
      createdAt: b.createdAt ? new Date(b.createdAt).toISOString() : null,
    })),
  };
}

/**
 * Approves or rejects a staff user, hospital, or blood bank and records an AuditLog entry.
 */
async function approveEntity(id, { approved, entityType }, adminUser) {
  let resolvedType = entityType || null;
  let doc = null;

  if (!resolvedType || resolvedType === 'user') {
    doc = await User.findById(id);
    if (doc) resolvedType = 'user';
  }
  if (!doc && (!resolvedType || resolvedType === 'hospital')) {
    doc = await Hospital.findById(id);
    if (doc) resolvedType = 'hospital';
  }
  if (!doc && (!resolvedType || resolvedType === 'bloodbank')) {
    doc = await BloodBank.findById(id);
    if (doc) resolvedType = 'bloodbank';
  }

  if (!doc) {
    throw new AppError(404, 'NOT_FOUND', 'Target user, hospital, or blood bank not found');
  }

  let before;
  let after;

  if (resolvedType === 'user') {
    before = { status: doc.status };
    doc.status = approved ? 'approved' : 'rejected';
    after = { status: doc.status };
  } else {
    before = { verified: doc.verified };
    doc.verified = Boolean(approved);
    after = { verified: doc.verified };
  }

  await doc.save();

  await logAudit({
    actor: adminUser.id,
    role: adminUser.role,
    action: 'admin.approval_updated',
    entity: resolvedType,
    entityId: doc._id.toString(),
    before,
    after,
  });

  return {
    id: doc._id.toString(),
    entityType: resolvedType,
    ...after,
  };
}

/**
 * Queries non-PII audit log entries with filters and pagination.
 */
async function getAuditLogs({ entityId, actor, action, from, to, page, limit }) {
  const filter = {};
  if (entityId) filter.entityId = entityId;
  if (actor) filter.actor = actor;
  if (action) filter.action = action;

  if (from || to) {
    filter.timestamp = {};
    if (from) {
      const fromDate = new Date(from);
      if (!Number.isNaN(fromDate.getTime())) {
        filter.timestamp.$gte = fromDate;
      }
    }
    if (to) {
      const toDate = new Date(to);
      if (!Number.isNaN(toDate.getTime())) {
        filter.timestamp.$lte = toDate;
      }
    }
    if (Object.keys(filter.timestamp).length === 0) {
      delete filter.timestamp;
    }
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(limit)
      .select('actor role action entity entityId before after timestamp -_id')
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return {
    items: items.map((entry) => ({
      ...entry,
      timestamp: entry.timestamp ? new Date(entry.timestamp).toISOString() : null,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

module.exports = {
  listPendingApprovals,
  approveEntity,
  getAuditLogs,
};
