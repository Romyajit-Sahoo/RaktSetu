const mongoose = require('mongoose');
const Donor = require('../models/donor.model');
const DonorMatch = require('../models/donorMatch.model');
const alertsConfig = require('../config/alerts');
const { BLOOD_GROUPS } = require('../utils/constants');
const { getCompatibleDonorGroups, getDeferralDaysForSex } = require('../config/matching');
const { haversineDistanceKm } = require('../utils/geo');
const { logAudit } = require('./audit.service');
const { sendDonorAlert } = require('./notification.service');
const { filterDonorsUnder24hCap } = require('./safeguards.service');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Checks whether a donor passes the configurable preliminary deferral interval since last donation.
 * Final medical eligibility is always determined by qualified professionals.
 */
function isDonorDeferralEligible(donor, now = new Date()) {
  if (!donor?.lastDonationDate) {
    return true;
  }
  const lastDate = new Date(donor.lastDonationDate);
  if (Number.isNaN(lastDate.getTime())) {
    return true;
  }
  const minDays = getDeferralDaysForSex(donor.sex);
  const elapsedDays = (now.getTime() - lastDate.getTime()) / MS_PER_DAY;
  return elapsedDays >= minDays;
}

/**
 * Finds nearby consenting, compatible, available potential donors using MongoDB $geoNear.
 * Supports radiusKm, limit, excludeDonorIds, patientCoordinates tiebreaker, and 24h cap.
 * Never claims medical eligibility; output is a preliminary filter only.
 */
async function findPotentialDonors({
  bloodGroup,
  component = 'whole_blood',
  coordinates,
  patientCoordinates = null,
  radiusKm = alertsConfig.WAVE_RADIUS_KM[0] || 10,
  limit = alertsConfig.ALERT_WAVE_SIZE,
  maxResults = null,
  excludeDonorIds = [],
  respectDailyCap = true,
  now = new Date(),
}) {
  if (!BLOOD_GROUPS.includes(bloodGroup)) {
    return [];
  }
  if (!Array.isArray(coordinates) || coordinates.length !== 2) {
    return [];
  }

  const compatibleGroups = getCompatibleDonorGroups(bloodGroup, component);
  if (compatibleGroups.length === 0) {
    return [];
  }

  const effectiveLimit = maxResults ?? limit;
  const excludeObjectIds = excludeDonorIds
    .map((id) => (mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(id) : null))
    .filter(Boolean);

  const query = {
    bloodGroup: { $in: compatibleGroups },
    'consents.contact': true,
    'consents.location': true,
    'consents.notifications': true,
    availability: true,
    status: 'active',
  };

  if (excludeObjectIds.length > 0) {
    query._id = { $nin: excludeObjectIds };
  }

  const rawMatches = await Donor.aggregate([
    {
      $geoNear: {
        near: { type: 'Point', coordinates },
        distanceField: 'distanceMeters',
        maxDistance: radiusKm * 1000,
        spherical: true,
        key: 'location',
        query,
      },
    },
    { $limit: Math.max(effectiveLimit * 4, 50) },
  ]);

  const deferralEligible = rawMatches.filter((donor) => isDonorDeferralEligible(donor, now));
  if (deferralEligible.length === 0) {
    return [];
  }

  let capFiltered = deferralEligible;
  if (respectDailyCap) {
    const eligibleCapIds = await filterDonorsUnder24hCap(
      deferralEligible.map((d) => d._id),
      now
    );
    capFiltered = deferralEligible.filter((d) => eligibleCapIds.has(d._id.toString()));
  }

  const enriched = capFiltered.map((donor) => {
    const distanceKm = Math.round((donor.distanceMeters / 1000) * 10) / 10;
    const patientTieKm = patientCoordinates
      ? haversineDistanceKm(patientCoordinates, donor.location?.coordinates) || 0
      : 0;
    return {
      ...donor,
      distanceKm,
      _patientTieKm: patientTieKm,
    };
  });

  enriched.sort((a, b) => {
    if (a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }
    if (a._patientTieKm !== b._patientTieKm) {
      return a._patientTieKm - b._patientTieKm;
    }
    return a.distanceMeters - b.distanceMeters;
  });

  return enriched.slice(0, effectiveLimit).map(({ _patientTieKm, ...donor }) => donor);
}

/**
 * Legacy helper retained for coordinator-triggered donor matching if invoked on status change.
 */
async function matchAndNotifyForRequest(requestDoc, actorContext = null) {
  const searchLocation = requestDoc.hospitalLocation || requestDoc.patientLocation;
  const coordinates = searchLocation?.coordinates;
  if (!coordinates) {
    return { matchedCount: 0, newlyNotifiedCount: 0 };
  }

  const existingMatches = await DonorMatch.find({ requestId: requestDoc._id })
    .select('donorId')
    .lean();
  const excludeDonorIds = existingMatches.map((m) => m.donorId);

  const potentialDonors = await findPotentialDonors({
    bloodGroup: requestDoc.bloodGroup,
    component: requestDoc.component,
    coordinates,
    patientCoordinates: requestDoc.patientLocation?.coordinates,
    excludeDonorIds,
  });

  let newlyNotifiedCount = 0;

  for (const donor of potentialDonors) {
    await DonorMatch.create({
      requestId: requestDoc._id,
      donorId: donor._id,
      wave: 1,
      status: 'notified',
      notifiedAt: new Date(),
    });
    await sendDonorAlert(donor, requestDoc);
    newlyNotifiedCount += 1;
  }

  await logAudit({
    actor: actorContext?.id || 'system',
    role: actorContext?.role || 'system',
    action: 'request.donors_matched',
    entity: 'bloodrequest',
    entityId: requestDoc._id.toString(),
    before: null,
    after: {
      matchedCount: potentialDonors.length,
      newlyNotifiedCount,
    },
  });

  return {
    matchedCount: potentialDonors.length,
    newlyNotifiedCount,
  };
}

module.exports = {
  isDonorDeferralEligible,
  findPotentialDonors,
  matchAndNotifyForRequest,
};
