const AuditLog = require('../models/auditLog.model');

/**
 * Records an immutable audit trail entry for an important system or staff action.
 */
async function logAudit({
  actor,
  role,
  action,
  entity,
  entityId,
  before = null,
  after = null,
  timestamp = new Date(),
}) {
  return AuditLog.create({
    actor: String(actor),
    role: String(role),
    action: String(action),
    entity: String(entity),
    entityId: String(entityId),
    before,
    after,
    timestamp,
  });
}

module.exports = {
  logAudit,
};
