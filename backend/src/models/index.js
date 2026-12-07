const User = require('./user.model');
const Hospital = require('./hospital.model');
const BloodBank = require('./bloodBank.model');
const Donor = require('./donor.model');
const ConsentRecord = require('./consentRecord.model');
const Inventory = require('./inventory.model');
const BloodRequest = require('./bloodRequest.model');
const DonorMatch = require('./donorMatch.model');
const Notification = require('./notification.model');
const Upload = require('./upload.model');
const AuditLog = require('./auditLog.model');

const ALL_MODELS = [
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
];

/**
 * Ensures all Mongoose schema indexes (including 2dsphere and unique indexes) are built.
 */
async function ensureAllIndexes() {
  await Promise.all(ALL_MODELS.map((model) => model.init()));
}

module.exports = {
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
};
