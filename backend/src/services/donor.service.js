const mongoose = require('mongoose');
const User = require('../models/user.model');
const Donor = require('../models/donor.model');
const ConsentRecord = require('../models/consentRecord.model');
const DonorMatch = require('../models/donorMatch.model');
const BloodRequest = require('../models/bloodRequest.model');
const { AppError } = require('../middleware/error.middleware');
const { CONSENT_TYPES } = require('../utils/constants');
const { haversineDistanceKm } = require('../utils/geo');
const { logAudit } = require('./audit.service');
const { deriveDisplayName, recordDonorResponse } = require('./donorResponse.service');

function formatDonorProfile(donorDoc) {
  return {
    donorId: donorDoc._id.toString(),
    userId: donorDoc.userId.toString(),
    displayName: donorDoc.displayName || '',
    bloodGroup: donorDoc.bloodGroup,
    sex: donorDoc.sex,
    location: donorDoc.location,
    generalArea: donorDoc.generalArea || '',
    consents: donorDoc.consents,
    lastDonationDate: donorDoc.lastDonationDate
      ? new Date(donorDoc.lastDonationDate).toISOString()
      : null,
    availability: donorDoc.availability,
    status: donorDoc.status,
    hasPushSubscription: Boolean(donorDoc.pushSubscription),
  };
}

/**
 * Registers or updates a donor profile and records timestamped ConsentRecord entries
 * for each of the three explicit consents (contact, location, notifications).
 */
async function registerDonorProfile(user, payload) {
  let parsedLastDonation = null;
  if (payload.lastDonationDate) {
    const dt = new Date(payload.lastDonationDate);
    if (Number.isNaN(dt.getTime())) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid lastDonationDate');
    }
    parsedLastDonation = dt;
  }

  const userDoc = await User.findById(user.id).select('name').lean();
  const displayName = deriveDisplayName(userDoc?.name);

  const donorDoc = await Donor.findOneAndUpdate(
    { userId: user.id },
    {
      $set: {
        displayName,
        bloodGroup: payload.bloodGroup,
        sex: payload.sex || 'unspecified',
        location: payload.location,
        generalArea: payload.generalArea || '',
        lastDonationDate: parsedLastDonation,
        consents: {
          contact: Boolean(payload.consents.contact),
          location: Boolean(payload.consents.location),
          notifications: Boolean(payload.consents.notifications),
        },
        availability: true,
        status: 'active',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const now = new Date();
  for (const consentType of CONSENT_TYPES) {
    const granted = Boolean(donorDoc.consents[consentType]);
    await ConsentRecord.create({
      subjectId: user.id,
      type: consentType,
      granted,
      timestamp: now,
      withdrawnAt: granted ? null : now,
    });
  }

  await logAudit({
    actor: user.id,
    role: user.role,
    action: 'donor.registered',
    entity: 'donor',
    entityId: donorDoc._id.toString(),
    before: null,
    after: {
      bloodGroup: donorDoc.bloodGroup,
      consents: donorDoc.consents,
      availability: donorDoc.availability,
    },
  });

  return formatDonorProfile(donorDoc);
}

/**
 * Returns the authenticated donor's profile and privacy-safe matched alerts/history.
 */
async function getMyDonorDashboard(user) {
  const donorDoc = await Donor.findOne({ userId: user.id }).lean();
  if (!donorDoc) {
    return { registered: false, profile: null, alerts: [] };
  }

  const matches = await DonorMatch.find({ donorId: donorDoc._id })
    .sort({ createdAt: -1 })
    .limit(20)
    .populate('requestId', 'bloodGroup component hospitalName status reviewStatus createdAt')
    .lean();

  const alerts = matches
    .filter((m) => m.requestId)
    .map((m) => ({
      matchId: m._id.toString(),
      requestRef: m.requestId._id.toString(),
      bloodGroup: m.requestId.bloodGroup,
      component: m.requestId.component,
      area: m.requestId.hospitalName || 'Nearby hospital',
      requestStatus: m.requestId.status,
      unreviewed: m.requestId.reviewStatus !== 'reviewed',
      matchStatus: m.status,
      shareContact: Boolean(m.shareContact),
      expiresAt: m.expiresAt ? new Date(m.expiresAt).toISOString() : null,
      respondedAt: m.respondedAt ? new Date(m.respondedAt).toISOString() : null,
      createdAt: m.createdAt ? new Date(m.createdAt).toISOString() : null,
    }));

  return {
    registered: true,
    profile: formatDonorProfile(donorDoc),
    alerts,
  };
}

/**
 * Updates donor consents immediately, recording ConsentRecord history and audit trail.
 */
async function updateDonorConsent(user, consentPatch) {
  const donorDoc = await Donor.findOne({ userId: user.id });
  if (!donorDoc) {
    throw new AppError(404, 'NOT_FOUND', 'Donor profile not found');
  }

  const beforeConsents = { ...donorDoc.consents };
  const now = new Date();

  for (const consentType of CONSENT_TYPES) {
    if (typeof consentPatch[consentType] === 'boolean') {
      const granted = consentPatch[consentType];
      donorDoc.consents[consentType] = granted;
      await ConsentRecord.create({
        subjectId: user.id,
        type: consentType,
        granted,
        timestamp: now,
        withdrawnAt: granted ? null : now,
      });
    }
  }

  await donorDoc.save();

  await logAudit({
    actor: user.id,
    role: user.role,
    action: 'donor.consent_updated',
    entity: 'donor',
    entityId: donorDoc._id.toString(),
    before: { consents: beforeConsents },
    after: { consents: donorDoc.consents },
  });

  return {
    donorId: donorDoc._id.toString(),
    consents: donorDoc.consents,
  };
}

async function updateDonorAvailability(user, availability) {
  const donorDoc = await Donor.findOne({ userId: user.id });
  if (!donorDoc) {
    throw new AppError(404, 'NOT_FOUND', 'Donor profile not found');
  }

  const prev = donorDoc.availability;
  donorDoc.availability = availability;
  await donorDoc.save();

  await logAudit({
    actor: user.id,
    role: user.role,
    action: 'donor.availability_updated',
    entity: 'donor',
    entityId: donorDoc._id.toString(),
    before: { availability: prev },
    after: { availability: donorDoc.availability },
  });

  return {
    donorId: donorDoc._id.toString(),
    availability: donorDoc.availability,
  };
}

async function savePushSubscription(user, payload) {
  const donorDoc = await Donor.findOne({ userId: user.id });
  if (!donorDoc) {
    throw new AppError(404, 'NOT_FOUND', 'Donor profile not found');
  }

  const subscription = payload.subscription || payload;
  donorDoc.pushSubscription = subscription;
  await donorDoc.save();

  await logAudit({
    actor: user.id,
    role: user.role,
    action: 'donor.push_subscribed',
    entity: 'donor',
    entityId: donorDoc._id.toString(),
    before: null,
    after: { hasPushSubscription: true },
  });

  return {
    donorId: donorDoc._id.toString(),
    subscribed: true,
  };
}

/**
 * Records a donor's response ("willing" or "unavailable") to an alert and notifies
 * patient & hospital rooms with role-appropriate payloads.
 */
async function respondToAlert(
  user,
  donorIdParam,
  { requestRef, response, sharePhoneWithPatient = false }
) {
  const donorDoc = await Donor.findOne({ userId: user.id });
  if (!donorDoc) {
    throw new AppError(404, 'NOT_FOUND', 'Donor profile not found');
  }
  if (donorDoc._id.toString() !== donorIdParam) {
    throw new AppError(403, 'FORBIDDEN', 'Cannot respond on behalf of another donor');
  }

  if (!mongoose.Types.ObjectId.isValid(requestRef)) {
    throw new AppError(404, 'NOT_FOUND', 'Blood request reference not found');
  }

  const requestDoc = await BloodRequest.findById(requestRef);
  if (!requestDoc) {
    throw new AppError(404, 'NOT_FOUND', 'Blood request not found');
  }

  return recordDonorResponse({
    donorDoc,
    requestDoc,
    actorUser: user,
    response,
    sharePhoneWithPatient,
  });
}

/**
 * Returns matched potential donors with coordinator-only phone numbers for tap-to-call.
 * Donors who withdrew contact or location consent are excluded immediately.
 */
async function getMatchesForRequest(requestId, user) {
  if (!user?.hospitalId) {
    throw new AppError(403, 'FORBIDDEN', 'Coordinator account is not linked to a hospital');
  }

  const requestDoc = await BloodRequest.findById(requestId).lean();
  if (!requestDoc) {
    throw new AppError(404, 'NOT_FOUND', 'Blood request not found');
  }
  if (!requestDoc.hospitalId || requestDoc.hospitalId.toString() !== user.hospitalId) {
    throw new AppError(403, 'FORBIDDEN', 'Access denied for requests outside your hospital');
  }

  const searchLocation = requestDoc.hospitalLocation || requestDoc.patientLocation;
  const matches = await DonorMatch.find({ requestId: requestDoc._id })
    .sort({ status: 1, respondedAt: -1, createdAt: 1 })
    .populate({
      path: 'donorId',
      select: 'userId displayName bloodGroup location consents generalArea availability status',
      populate: { path: 'userId', select: 'name phone' },
    })
    .lean();

  const statusRank = { willing: 1, notified: 2, unavailable: 3, expired: 4, cancelled: 5 };

  return matches
    .filter(
      (m) =>
        m.donorId &&
        m.donorId.consents?.contact === true &&
        m.donorId.consents?.location === true &&
        m.donorId.status === 'active'
    )
    .map((m) => ({
      donorId: m.donorId._id.toString(),
      displayName: m.donorId.displayName || deriveDisplayName(m.donorId.userId?.name),
      bloodGroup: m.donorId.bloodGroup,
      distanceKm: haversineDistanceKm(searchLocation?.coordinates, m.donorId.location?.coordinates),
      generalArea: m.donorId.generalArea || '',
      status: m.status,
      shareContact: Boolean(m.shareContact),
      phone: m.donorId.userId?.phone || '',
      respondedAt: m.respondedAt ? new Date(m.respondedAt).toISOString() : null,
      isPotentialDonorOnly: true,
    }))
    .sort((a, b) => (statusRank[a.status] || 9) - (statusRank[b.status] || 9));
}

module.exports = {
  registerDonorProfile,
  getMyDonorDashboard,
  updateDonorConsent,
  updateDonorAvailability,
  savePushSubscription,
  respondToAlert,
  getMatchesForRequest,
};
