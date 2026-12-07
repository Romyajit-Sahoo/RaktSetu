const BloodRequest = require('../models/bloodRequest.model');
const DonorMatch = require('../models/donorMatch.model');
const Notification = require('../models/notification.model');
const User = require('../models/user.model');
const env = require('../config/env');
const { emitToRoom } = require('../config/socket');
const { logAudit } = require('./audit.service');
const { assertTransition } = require('./requestStateMachine');

async function escalateRequest(requestDoc, reason, now) {
  const prevStatus = requestDoc.status;
  assertTransition(prevStatus, 'escalated');

  requestDoc.status = 'escalated';
  await requestDoc.save();

  await logAudit({
    actor: 'system',
    role: 'system',
    action: 'request.escalated',
    entity: 'bloodrequest',
    entityId: requestDoc._id.toString(),
    before: { status: prevStatus },
    after: { status: 'escalated', reason },
  });

  // Notify hospital coordinators first, then admins via persistent Notification records.
  const recipientFilter = requestDoc.hospitalId
    ? {
        $or: [
          { role: 'coordinator', hospitalId: requestDoc.hospitalId, status: 'approved' },
          { role: 'admin', status: 'approved' },
        ],
      }
    : { role: 'admin', status: 'approved' };

  const recipients = await User.find(recipientFilter).select('_id').lean();
  if (recipients.length > 0) {
    await Notification.insertMany(
      recipients.map((user) => ({
        type: 'escalation',
        recipient: user._id,
        requestId: requestDoc._id,
        status: 'sent',
        sentAt: now,
      }))
    );
  }

  if (requestDoc.hospitalId) {
    emitToRoom(`hospital:${requestDoc.hospitalId.toString()}`, 'escalation:triggered', {
      requestId: requestDoc._id.toString(),
      reason,
    });
    emitToRoom(`hospital:${requestDoc.hospitalId.toString()}`, 'status:changed', {
      requestId: requestDoc._id.toString(),
      status: 'escalated',
      updatedAt: now.toISOString(),
    });
  }

  emitToRoom(`request:${requestDoc.trackingToken}`, 'status:changed', {
    requestId: requestDoc._id.toString(),
    status: 'escalated',
    updatedAt: now.toISOString(),
  });
}

/**
 * Checks for overdue requests awaiting hospital verification or donor response
 * using configurable timeout thresholds (VERIFY_TIMEOUT_MIN, DONOR_TIMEOUT_MIN).
 */
async function runEscalationCheck(now = new Date()) {
  const verifyCutoff = new Date(now.getTime() - env.verifyTimeoutMin * 60 * 1000);
  const donorCutoff = new Date(now.getTime() - env.donorTimeoutMin * 60 * 1000);

  const overdueBankSearch = await BloodRequest.find({
    status: 'bank_search',
    reviewStatus: { $ne: 'flagged' },
    createdAt: { $lte: verifyCutoff },
  });

  let verifyEscalated = 0;
  for (const reqDoc of overdueBankSearch) {
    await escalateRequest(reqDoc, 'review_timeout', now);
    verifyEscalated += 1;
  }

  const overdueDonorSearch = await BloodRequest.find({
    status: 'donor_search',
    updatedAt: { $lte: donorCutoff },
  });

  let donorEscalated = 0;
  for (const reqDoc of overdueDonorSearch) {
    const willingCount = await DonorMatch.countDocuments({
      requestId: reqDoc._id,
      status: 'willing',
    });
    if (willingCount === 0) {
      await escalateRequest(reqDoc, 'donor_response_timeout', now);
      donorEscalated += 1;
    }
  }

  return {
    verifyEscalated,
    donorEscalated,
  };
}

module.exports = {
  runEscalationCheck,
  escalateRequest,
};
