const cron = require('node-cron');
const DonorMatch = require('../models/donorMatch.model');
const BloodRequest = require('../models/bloodRequest.model');
const { emitToRoom } = require('../config/socket');
const { logAudit } = require('../services/audit.service');
const logger = require('../utils/logger');

let alertWaveTask = null;

/**
 * Expires pending DonorMatch alerts whose expiresAt has passed and notifies
 * both patient tracking rooms and affected donor rooms.
 */
async function expireOverdueAlerts(now = new Date()) {
  const overdueMatches = await DonorMatch.find({
    status: 'notified',
    expiresAt: { $ne: null, $lte: now },
  })
    .select('_id requestId donorId')
    .lean();

  if (overdueMatches.length === 0) {
    return { expiredCount: 0 };
  }

  await DonorMatch.updateMany(
    { _id: { $in: overdueMatches.map((m) => m._id) } },
    { $set: { status: 'expired' } }
  );

  const matchesByRequest = new Map();
  for (const match of overdueMatches) {
    const reqKey = match.requestId.toString();
    if (!matchesByRequest.has(reqKey)) {
      matchesByRequest.set(reqKey, []);
    }
    matchesByRequest.get(reqKey).push(match.donorId.toString());
  }

  const requestDocs = await BloodRequest.find({
    _id: { $in: Array.from(matchesByRequest.keys()) },
  })
    .select('_id trackingToken')
    .lean();

  for (const reqDoc of requestDocs) {
    const reqId = reqDoc._id.toString();
    const payload = { requestRef: reqId };
    emitToRoom(`request:${reqDoc.trackingToken}`, 'alerts:expired', payload);

    const donorIds = matchesByRequest.get(reqId) || [];
    for (const donorId of donorIds) {
      emitToRoom(`donor:${donorId}`, 'alerts:expired', payload);
    }

    await logAudit({
      actor: 'system',
      role: 'system',
      action: 'donor_alert.expired',
      entity: 'bloodrequest',
      entityId: reqId,
      before: null,
      after: { expiredCount: donorIds.length },
    });
  }

  return { expiredCount: overdueMatches.length };
}

function startAlertWaveJob() {
  if (alertWaveTask) return alertWaveTask;

  alertWaveTask = cron.schedule('* * * * *', async () => {
    try {
      const result = await expireOverdueAlerts();
      if (result.expiredCount > 0) {
        logger.info(result, 'Alert wave job expired overdue donor alerts');
      }
    } catch (err) {
      logger.error({ errMessage: err.message }, 'Alert wave expiry job failed');
    }
  });

  return alertWaveTask;
}

function stopAlertWaveJob() {
  if (alertWaveTask) {
    alertWaveTask.stop();
    alertWaveTask = null;
  }
}

module.exports = {
  expireOverdueAlerts,
  startAlertWaveJob,
  stopAlertWaveJob,
};
