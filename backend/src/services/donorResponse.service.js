const BloodRequest = require('../models/bloodRequest.model');
const DonorMatch = require('../models/donorMatch.model');
const alertsConfig = require('../config/alerts');
const { AppError } = require('../middleware/error.middleware');
const { emitToRoom } = require('../config/socket');
const { haversineDistanceKm } = require('../utils/geo');
const { logAudit } = require('./audit.service');
const { canTransition } = require('./requestStateMachine');

/**
 * Derives privacy-safe "First L." display name from a full name.
 */
function deriveDisplayName(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Donor';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1].charAt(0).toUpperCase()}.`;
}

function computeNextWaveAvailableAt(requestDoc) {
  if (!requestDoc?.lastAlertAt) return null;
  const wavesSent = Array.isArray(requestDoc.alertWaves) ? requestDoc.alertWaves.length : 0;
  if (wavesSent >= alertsConfig.WAVE_RADIUS_KM.length) return null;
  const waitMin = Math.max(alertsConfig.ALERT_COOLDOWN_MIN, alertsConfig.WAVE_WAIT_MIN);
  return new Date(new Date(requestDoc.lastAlertAt).getTime() + waitMin * 60 * 1000).toISOString();
}

/**
 * Aggregates patient-safe counts and willing donor list (first name + initial, distance,
 * optional phone ONLY when shareContact is true).
 */
async function buildPatientDonorResponses(requestDoc) {
  const searchLocation = requestDoc.hospitalLocation || requestDoc.patientLocation;
  const matches = await DonorMatch.find({ requestId: requestDoc._id })
    .sort({ respondedAt: 1, createdAt: 1 })
    .populate({
      path: 'donorId',
      select: 'displayName location userId',
      populate: { path: 'userId', select: 'name phone' },
    })
    .lean();

  let alertedCount = 0;
  let waitingCount = 0;
  let unavailableCount = 0;
  const willing = [];

  for (const m of matches) {
    alertedCount += 1;
    if (m.status === 'notified') {
      waitingCount += 1;
    } else if (m.status === 'unavailable') {
      unavailableCount += 1;
    } else if (m.status === 'willing' && m.donorId) {
      const displayName =
        m.donorId.displayName || deriveDisplayName(m.donorId.userId?.name) || 'Donor';
      const distanceKm = haversineDistanceKm(
        searchLocation?.coordinates,
        m.donorId.location?.coordinates
      );
      willing.push({
        displayName,
        distanceKm,
        phone: m.shareContact ? m.donorId.userId?.phone || null : null,
        respondedAt: m.respondedAt ? new Date(m.respondedAt).toISOString() : null,
      });
    }
  }

  return {
    alertedCount,
    waitingCount,
    unavailableCount,
    willing,
    nextWaveAvailableAt: computeNextWaveAvailableAt(requestDoc),
  };
}

/**
 * Records a donor's response ("willing" or "unavailable") with optional phone opt-in
 * and emits role-scoped donor:response events to patient and coordinator rooms.
 */
async function recordDonorResponse({
  donorDoc,
  requestDoc,
  actorUser,
  response,
  sharePhoneWithPatient = false,
}) {
  const matchDoc = await DonorMatch.findOne({
    requestId: requestDoc._id,
    donorId: donorDoc._id,
  });

  if (!matchDoc) {
    throw new AppError(404, 'NOT_FOUND', 'No alert found for this donor and request');
  }

  if (matchDoc.status === 'expired' || matchDoc.status === 'cancelled') {
    throw new AppError(409, 'CONFLICT', 'This donor alert has ended or was cancelled');
  }

  const now = new Date();
  const prevMatchStatus = matchDoc.status;
  const shareContact = response === 'willing' ? Boolean(sharePhoneWithPatient) : false;

  matchDoc.status = response;
  matchDoc.respondedAt = now;
  matchDoc.shareContact = shareContact;
  await matchDoc.save();

  if (response === 'willing' && canTransition(requestDoc.status, 'donor_responded')) {
    const prevReqStatus = requestDoc.status;
    requestDoc.status = 'donor_responded';
    await requestDoc.save();

    await logAudit({
      actor: actorUser?.id || donorDoc.userId?.toString() || 'donor',
      role: actorUser?.role || 'donor',
      action: 'request.status_changed',
      entity: 'bloodrequest',
      entityId: requestDoc._id.toString(),
      before: { status: prevReqStatus },
      after: { status: 'donor_responded' },
    });
  }

  await logAudit({
    actor: actorUser?.id || donorDoc.userId?.toString() || 'donor',
    role: actorUser?.role || 'donor',
    action: 'donor.responded',
    entity: 'donormatch',
    entityId: matchDoc._id.toString(),
    before: { status: prevMatchStatus },
    after: {
      status: response,
      shareContact,
      requestId: requestDoc._id.toString(),
    },
  });

  const donorUser = donorDoc.populated('userId')
    ? donorDoc.userId
    : await donorDoc.populate('userId', 'name phone').then((d) => d.userId);

  const displayName = donorDoc.displayName || deriveDisplayName(donorUser?.name);
  const donorPhone = donorUser?.phone || '';
  const searchLocation = requestDoc.hospitalLocation || requestDoc.patientLocation;
  const distanceKm = haversineDistanceKm(
    searchLocation?.coordinates,
    donorDoc.location?.coordinates
  );
  const summary = await buildPatientDonorResponses(requestDoc);
  const counts = {
    alertedCount: summary.alertedCount,
    waitingCount: summary.waitingCount,
    unavailableCount: summary.unavailableCount,
    willingCount: summary.willing.length,
  };

  // Patient-safe event: includes phone ONLY when donor opted in via sharePhoneWithPatient.
  emitToRoom(`request:${requestDoc.trackingToken}`, 'donor:response', {
    requestRef: requestDoc._id.toString(),
    displayName,
    distanceKm,
    response,
    phone: shareContact ? donorPhone || null : null,
    respondedAt: matchDoc.respondedAt.toISOString(),
    counts,
  });

  // Coordinator event: includes full phone + shareContact + donorId.
  if (requestDoc.hospitalId) {
    const hospitalRoom = `hospital:${requestDoc.hospitalId.toString()}`;
    emitToRoom(hospitalRoom, 'donor:response', {
      requestRef: requestDoc._id.toString(),
      requestId: requestDoc._id.toString(),
      donorId: donorDoc._id.toString(),
      displayName,
      distanceKm,
      response,
      phone: donorPhone,
      shareContact,
      respondedAt: matchDoc.respondedAt.toISOString(),
      counts,
    });
    emitToRoom(hospitalRoom, 'donor:responded', {
      requestId: requestDoc._id.toString(),
      donorId: donorDoc._id.toString(),
      response,
    });
  }

  const statusPayload = {
    requestId: requestDoc._id.toString(),
    status: requestDoc.status,
    updatedAt: requestDoc.updatedAt
      ? new Date(requestDoc.updatedAt).toISOString()
      : now.toISOString(),
  };
  emitToRoom(`request:${requestDoc.trackingToken}`, 'status:changed', statusPayload);
  if (requestDoc.hospitalId) {
    emitToRoom(`hospital:${requestDoc.hospitalId.toString()}`, 'status:changed', statusPayload);
  }

  return {
    requestId: requestDoc._id.toString(),
    donorId: donorDoc._id.toString(),
    status: matchDoc.status,
    shareContact: matchDoc.shareContact,
    respondedAt: matchDoc.respondedAt.toISOString(),
  };
}

async function getPatientDonorResponses(trackingToken) {
  const requestDoc = await BloodRequest.findOne({ trackingToken })
    .select('_id trackingToken status hospitalLocation patientLocation alertWaves lastAlertAt')
    .lean();

  if (!requestDoc) {
    throw new AppError(404, 'NOT_FOUND', 'Blood request not found');
  }

  return buildPatientDonorResponses(requestDoc);
}

module.exports = {
  deriveDisplayName,
  computeNextWaveAvailableAt,
  buildPatientDonorResponses,
  recordDonorResponse,
  getPatientDonorResponses,
};
