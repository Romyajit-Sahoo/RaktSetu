const BloodRequest = require('../models/bloodRequest.model');
const DonorMatch = require('../models/donorMatch.model');
const alertsConfig = require('../config/alerts');
const env = require('../config/env');
const { AppError } = require('../middleware/error.middleware');
const { emitToRoom } = require('../config/socket');
const { logAudit } = require('./audit.service');
const { assertTransition } = require('./requestStateMachine');
const { checkWaveSafeguards } = require('./safeguards.service');
const { findPotentialDonors } = require('./matching.service');
const { sendDonorAlert } = require('./notification.service');
const { scheduleAutoResponses } = require('./mockAutoResponder.service');

/**
 * Triggers an automatic donor alert wave directly from the patient's tracking token
 * after checking CR-001 safeguards (no hospital verification gate required).
 */
async function triggerDonorAlertWave(trackingToken, { ip = '', now = new Date() } = {}) {
  const requestDoc = await BloodRequest.findOne({ trackingToken });
  if (!requestDoc) {
    throw new AppError(404, 'NOT_FOUND', 'Blood request not found');
  }

  const { nextWave, radiusKm, normalizedIp, normalizedPhone } = await checkWaveSafeguards({
    requestDoc,
    ip,
    now,
  });

  const existingMatches = await DonorMatch.find({ requestId: requestDoc._id })
    .select('donorId')
    .lean();
  const excludeDonorIds = existingMatches.map((m) => m.donorId);

  const searchLocation = requestDoc.hospitalLocation || requestDoc.patientLocation;
  const matchedDonors = await findPotentialDonors({
    bloodGroup: requestDoc.bloodGroup,
    component: requestDoc.component,
    coordinates: searchLocation?.coordinates,
    patientCoordinates: requestDoc.patientLocation?.coordinates,
    radiusKm,
    limit: alertsConfig.ALERT_WAVE_SIZE,
    excludeDonorIds,
    now,
  });

  if (matchedDonors.length === 0) {
    const isFinalWave = nextWave >= alertsConfig.WAVE_RADIUS_KM.length;
    throw new AppError(
      422,
      'NO_MATCHING_DONORS',
      'No eligible consenting donors found within this radius right now',
      [{ wave: nextWave, radiusKm, escalate: isFinalWave, helpline: env.stateHelpline }]
    );
  }

  const expiresAt = new Date(now.getTime() + alertsConfig.ALERT_EXPIRY_MIN * 60 * 1000);
  const waitMin = Math.max(alertsConfig.ALERT_COOLDOWN_MIN, alertsConfig.WAVE_WAIT_MIN);
  const nextWaveAvailableAt =
    nextWave < alertsConfig.WAVE_RADIUS_KM.length
      ? new Date(now.getTime() + waitMin * 60 * 1000).toISOString()
      : null;

  for (const donor of matchedDonors) {
    await DonorMatch.create({
      requestId: requestDoc._id,
      donorId: donor._id,
      wave: nextWave,
      status: 'notified',
      notifiedAt: now,
      expiresAt,
      shareContact: false,
    });
    await sendDonorAlert(donor, requestDoc, { expiresAt });
  }

  const prevStatus = requestDoc.status;
  if (prevStatus === 'submitted' || prevStatus === 'bank_search') {
    assertTransition(prevStatus, 'donor_search');
    requestDoc.status = 'donor_search';
  }

  requestDoc.alertWaves.push({
    wave: nextWave,
    sentAt: now,
    radiusKm,
    alertedCount: matchedDonors.length,
  });
  requestDoc.lastAlertAt = now;
  requestDoc.donorAlertsRequestedBy = {
    ip: normalizedIp,
    phone: normalizedPhone,
  };
  await requestDoc.save();

  await logAudit({
    actor: 'patient',
    role: 'guest',
    action: 'donor_alert.sent',
    entity: 'bloodrequest',
    entityId: requestDoc._id.toString(),
    before: { status: prevStatus, waves: nextWave - 1 },
    // Never log phone numbers or IP addresses in audit logs.
    after: {
      status: requestDoc.status,
      wave: nextWave,
      radiusKm,
      alertedCount: matchedDonors.length,
    },
  });

  const alertsSentPayload = {
    wave: nextWave,
    alertedCount: matchedDonors.length,
    radiusKm,
    nextWaveAvailableAt,
    expiresAt: expiresAt.toISOString(),
  };
  emitToRoom(`request:${requestDoc.trackingToken}`, 'alerts:sent', alertsSentPayload);
  if (requestDoc.hospitalId) {
    emitToRoom(`hospital:${requestDoc.hospitalId.toString()}`, 'alerts:sent', alertsSentPayload);
  }

  if (prevStatus !== requestDoc.status) {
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
  }

  if (env.mockMode && env.mockAutoRespond) {
    scheduleAutoResponses({
      requestId: requestDoc._id.toString(),
      donors: matchedDonors,
    });
  }

  return alertsSentPayload;
}

module.exports = {
  triggerDonorAlertWave,
};
