const crypto = require('crypto');
const mongoose = require('mongoose');
const BloodRequest = require('../models/bloodRequest.model');
const Hospital = require('../models/hospital.model');
const DonorMatch = require('../models/donorMatch.model');
const AuditLog = require('../models/auditLog.model');
const { AppError } = require('../middleware/error.middleware');
const env = require('../config/env');
const { emitToRoom } = require('../config/socket');
const { BLOOD_GROUPS } = require('../utils/constants');
const { assertTransition, canTransition } = require('./requestStateMachine');
const { logAudit } = require('./audit.service');
const { searchBloodBanks } = require('./bloodBankSearch.service');
const matchingService = require('./matching.service');

const COORDINATOR_DONE_STATUSES = new Set([
  'donor_search',
  'donor_responded',
  'hospital_coordination',
  'medical_screening',
  'fulfilled',
  'escalated',
  'closed',
]);

const ARRANGEMENT_DONE_STATUSES = new Set([
  'donor_responded',
  'hospital_coordination',
  'medical_screening',
  'fulfilled',
  'closed',
]);

const COMPLETED_DONE_STATUSES = new Set(['fulfilled', 'closed']);

const IN_PROGRESS_STATUSES = [
  'bank_search',
  'donor_search',
  'donor_responded',
  'hospital_coordination',
  'medical_screening',
  'escalated',
];

const COMPLETED_OR_CANCELLED_STATUSES = ['fulfilled', 'cancelled', 'closed'];

function generateTrackingToken() {
  return crypto.randomBytes(24).toString('base64url');
}

function buildTrackingSteps(status, reviewStatus = 'unreviewed') {
  return [
    { key: 'received', done: true },
    { key: 'banks_searched', done: true },
    {
      key: 'coordinator_notified',
      done: COORDINATOR_DONE_STATUSES.has(status) || reviewStatus === 'reviewed',
    },
    { key: 'arrangement', done: ARRANGEMENT_DONE_STATUSES.has(status) },
    { key: 'completed', done: COMPLETED_DONE_STATUSES.has(status) },
  ];
}

function emitStatusChangeEvents(requestDoc) {
  const payload = {
    requestId: requestDoc._id.toString(),
    status: requestDoc.status,
    reviewStatus: requestDoc.reviewStatus || 'unreviewed',
    updatedAt: requestDoc.updatedAt
      ? new Date(requestDoc.updatedAt).toISOString()
      : new Date().toISOString(),
  };

  emitToRoom(`request:${requestDoc.trackingToken}`, 'status:changed', payload);
  if (requestDoc.hospitalId) {
    emitToRoom(`hospital:${requestDoc.hospitalId.toString()}`, 'status:changed', payload);
  }
}

async function getAuthorizedCoordinatorRequest(requestId, user) {
  if (!user?.hospitalId) {
    throw new AppError(403, 'FORBIDDEN', 'Coordinator account is not linked to a hospital');
  }

  const requestDoc = await BloodRequest.findById(requestId);
  if (!requestDoc) {
    throw new AppError(404, 'NOT_FOUND', 'Blood request not found');
  }

  if (!requestDoc.hospitalId || requestDoc.hospitalId.toString() !== user.hospitalId) {
    throw new AppError(403, 'FORBIDDEN', 'Access denied for requests outside your hospital');
  }

  return requestDoc;
}

async function cancelPendingMatchesAndNotify(requestDoc) {
  const pendingMatches = await DonorMatch.find({
    requestId: requestDoc._id,
    status: 'notified',
  }).select('_id donorId');

  if (pendingMatches.length === 0) {
    return 0;
  }

  await DonorMatch.updateMany(
    { _id: { $in: pendingMatches.map((m) => m._id) } },
    { $set: { status: 'cancelled' } }
  );

  const payload = { requestRef: requestDoc._id.toString() };
  emitToRoom(`request:${requestDoc.trackingToken}`, 'request:flagged', payload);
  for (const match of pendingMatches) {
    if (match.donorId) {
      emitToRoom(`donor:${match.donorId.toString()}`, 'request:flagged', payload);
    }
  }
  return pendingMatches.length;
}

async function createRequest(payload, actorContext = null) {
  const trackingToken = generateTrackingToken();

  let hospitalId = payload.hospital?.hospitalId || payload.hospitalId || null;
  let hospitalName = payload.hospital?.name || payload.hospitalName || '';
  let hospitalLocation = payload.hospitalLocation || undefined;

  if (hospitalId) {
    const hospitalDoc = mongoose.Types.ObjectId.isValid(hospitalId)
      ? await Hospital.findById(hospitalId).select('name location').lean()
      : await Hospital.findOne({ mockCode: hospitalId }).select('name location').lean();
    if (hospitalDoc) {
      hospitalId = hospitalDoc._id;
      if (!hospitalName) {
        hospitalName = hospitalDoc.name;
      }
      if (!hospitalLocation && hospitalDoc.location) {
        hospitalLocation = hospitalDoc.location;
      }
    } else {
      hospitalId = null;
    }
  }

  // Enforce CR-001 §5.5 initial status transition: submitted -> bank_search (parallel reviewStatus).
  assertTransition('submitted', 'bank_search');

  const requestDoc = await BloodRequest.create({
    trackingToken,
    bloodGroup: payload.bloodGroup,
    component: payload.component,
    units: payload.units,
    urgency: payload.urgency,
    hospitalId,
    hospitalName,
    patientLocation: payload.patientLocation,
    hospitalLocation,
    status: 'bank_search',
    reviewStatus: 'unreviewed',
    createdVia: payload.createdVia,
    submittedBy: payload.submittedBy || { type: 'self', patientAgreed: true },
    contactPhone: payload.contactPhone,
    language: payload.language,
    notes: payload.notes || '',
    isMock: Boolean(payload.isMock),
  });

  await logAudit({
    actor: actorContext?.id || 'guest',
    role: actorContext?.role || 'guest',
    action: 'request.created',
    entity: 'bloodrequest',
    entityId: requestDoc._id.toString(),
    before: { status: 'submitted' },
    // Never store contactPhone, coordinates, or helper identity in audit logs.
    after: {
      status: requestDoc.status,
      reviewStatus: requestDoc.reviewStatus,
      bloodGroup: requestDoc.bloodGroup,
      component: requestDoc.component,
      units: requestDoc.units,
      urgency: requestDoc.urgency,
      createdVia: requestDoc.createdVia,
    },
  });

  // Emit request:created ONLY after the database write and audit log succeed.
  if (requestDoc.hospitalId) {
    emitToRoom(`hospital:${requestDoc.hospitalId.toString()}`, 'request:created', {
      requestId: requestDoc._id.toString(),
      bloodGroup: requestDoc.bloodGroup,
      component: requestDoc.component,
      units: requestDoc.units,
      urgency: requestDoc.urgency,
      status: requestDoc.status,
      reviewStatus: requestDoc.reviewStatus,
      hospitalName: requestDoc.hospitalName,
      createdAt: requestDoc.createdAt ? new Date(requestDoc.createdAt).toISOString() : null,
    });
  }

  const searchLocation = requestDoc.hospitalLocation || requestDoc.patientLocation;
  const bankResults = await searchBloodBanks({
    bloodGroup: requestDoc.bloodGroup,
    component: requestDoc.component,
    units: requestDoc.units,
    lng: searchLocation.coordinates[0],
    lat: searchLocation.coordinates[1],
  });

  return {
    requestId: requestDoc._id.toString(),
    trackingToken: requestDoc.trackingToken,
    status: requestDoc.status,
    reviewStatus: requestDoc.reviewStatus,
    bankResults,
  };
}

/**
 * Returns strictly patient-safe tracking status and 5 progress steps.
 * Never exposes donor phones, donor identities, or internal fields.
 */
async function getRequestByTrackingToken(trackingToken) {
  const requestDoc = await BloodRequest.findOne({ trackingToken })
    .select(
      'status reviewStatus bloodGroup component units hospitalName patientLocation hospitalLocation updatedAt'
    )
    .lean();

  if (!requestDoc) {
    throw new AppError(404, 'NOT_FOUND', 'Blood request not found');
  }

  const willingDonorCount = await DonorMatch.countDocuments({
    requestId: requestDoc._id,
    status: 'willing',
  });

  let nearbyBanks = [];
  if (requestDoc.status === 'escalated') {
    const coords =
      requestDoc.hospitalLocation?.coordinates || requestDoc.patientLocation?.coordinates;
    if (coords) {
      nearbyBanks = (
        await searchBloodBanks({
          bloodGroup: requestDoc.bloodGroup,
          component: requestDoc.component,
          units: requestDoc.units,
          lng: coords[0],
          lat: coords[1],
          radiusKm: 50,
        })
      ).slice(0, 3);
    }
  }

  return {
    status: requestDoc.status,
    reviewStatus: requestDoc.reviewStatus || 'unreviewed',
    bloodGroup: requestDoc.bloodGroup,
    component: requestDoc.component,
    units: requestDoc.units,
    hospitalName: requestDoc.hospitalName,
    steps: buildTrackingSteps(requestDoc.status, requestDoc.reviewStatus),
    willingDonorCount,
    helpline: env.stateHelpline,
    ...(requestDoc.status === 'escalated' ? { nearbyBanks } : {}),
    updatedAt: requestDoc.updatedAt ? new Date(requestDoc.updatedAt).toISOString() : null,
  };
}

async function listRequestsForCoordinator(
  { status, reviewStatus, urgency, hospitalId, page, limit },
  user
) {
  if (!user?.hospitalId) {
    throw new AppError(403, 'FORBIDDEN', 'Coordinator account is not linked to a hospital');
  }
  if (hospitalId && hospitalId !== user.hospitalId) {
    throw new AppError(403, 'FORBIDDEN', 'Cannot view requests for another hospital');
  }

  const scopedHospitalId = new mongoose.Types.ObjectId(user.hospitalId);
  const match = { hospitalId: scopedHospitalId };

  if (status) {
    const statuses = status
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    match.status = statuses.length === 1 ? statuses[0] : { $in: statuses };
  }
  if (reviewStatus) {
    match.reviewStatus = reviewStatus;
  }
  if (urgency) {
    match.urgency = urgency;
  }

  const skip = (page - 1) * limit;

  const [items, total, needsVerification, inProgress, completed] = await Promise.all([
    BloodRequest.aggregate([
      { $match: match },
      {
        $addFields: {
          urgencyRank: {
            $switch: {
              branches: [
                { case: { $eq: ['$urgency', 'critical'] }, then: 1 },
                { case: { $eq: ['$urgency', 'urgent'] }, then: 2 },
              ],
              default: 3,
            },
          },
        },
      },
      { $sort: { urgencyRank: 1, createdAt: 1 } },
      { $skip: skip },
      { $limit: limit },
      {
        $project: {
          _id: 0,
          requestId: { $toString: '$_id' },
          bloodGroup: 1,
          component: 1,
          units: 1,
          urgency: 1,
          status: 1,
          reviewStatus: { $ifNull: ['$reviewStatus', 'unreviewed'] },
          alertWaves: { $ifNull: ['$alertWaves', []] },
          lastAlertAt: 1,
          hospitalId: { $toString: '$hospitalId' },
          hospitalName: 1,
          createdVia: 1,
          submittedBy: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      },
    ]),
    BloodRequest.countDocuments(match),
    BloodRequest.countDocuments({
      hospitalId: scopedHospitalId,
      reviewStatus: 'unreviewed',
      status: { $nin: COMPLETED_OR_CANCELLED_STATUSES },
    }),
    BloodRequest.countDocuments({
      hospitalId: scopedHospitalId,
      status: { $in: IN_PROGRESS_STATUSES },
    }),
    BloodRequest.countDocuments({
      hospitalId: scopedHospitalId,
      status: { $in: COMPLETED_OR_CANCELLED_STATUSES },
    }),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
    summary: {
      needsVerification,
      inProgress,
      completed,
    },
  };
}

async function getCoordinatorRequestDetail(requestId, user) {
  const requestDoc = await getAuthorizedCoordinatorRequest(requestId, user);
  const searchLocation = requestDoc.hospitalLocation || requestDoc.patientLocation;

  const [bankResults, timeline, matches] = await Promise.all([
    searchBloodBanks({
      bloodGroup: requestDoc.bloodGroup,
      component: requestDoc.component,
      units: requestDoc.units,
      lng: searchLocation.coordinates[0],
      lat: searchLocation.coordinates[1],
    }),
    AuditLog.find({ entity: 'bloodrequest', entityId: requestDoc._id.toString() })
      .sort({ timestamp: 1 })
      .select('actor role action before after timestamp -_id')
      .lean(),
    DonorMatch.find({ requestId: requestDoc._id }).select('status').lean(),
  ]);

  const donorAlertSummary = {
    sent: matches.length,
    willing: matches.filter((m) => m.status === 'willing').length,
    unavailable: matches.filter((m) => m.status === 'unavailable').length,
    waiting: matches.filter((m) => m.status === 'notified').length,
    expired: matches.filter((m) => m.status === 'expired').length,
  };

  return {
    requestId: requestDoc._id.toString(),
    bloodGroup: requestDoc.bloodGroup,
    component: requestDoc.component,
    units: requestDoc.units,
    urgency: requestDoc.urgency,
    status: requestDoc.status,
    reviewStatus: requestDoc.reviewStatus || 'unreviewed',
    alertWaves: requestDoc.alertWaves || [],
    lastAlertAt: requestDoc.lastAlertAt ? new Date(requestDoc.lastAlertAt).toISOString() : null,
    donorAlertSummary,
    hospitalId: requestDoc.hospitalId ? requestDoc.hospitalId.toString() : null,
    hospitalName: requestDoc.hospitalName,
    contactPhone: requestDoc.contactPhone,
    language: requestDoc.language,
    createdVia: requestDoc.createdVia,
    submittedBy: requestDoc.submittedBy,
    notes: requestDoc.notes,
    patientLocation: requestDoc.patientLocation,
    hospitalLocation: requestDoc.hospitalLocation || null,
    bankResults,
    timeline,
    verifiedAt: requestDoc.verifiedAt ? new Date(requestDoc.verifiedAt).toISOString() : null,
    reviewedAt: requestDoc.reviewedAt ? new Date(requestDoc.reviewedAt).toISOString() : null,
    flaggedAt: requestDoc.flaggedAt ? new Date(requestDoc.flaggedAt).toISOString() : null,
    createdAt: requestDoc.createdAt ? new Date(requestDoc.createdAt).toISOString() : null,
    updatedAt: requestDoc.updatedAt ? new Date(requestDoc.updatedAt).toISOString() : null,
  };
}

/**
 * CR1.9: Parallel hospital coordinator review ("reviewed" or "flagged").
 * Flagging cancels the request, expires/cancels pending donor alerts, and notifies patient & donors.
 */
async function reviewRequest(requestId, { reviewStatus, note = '' }, user) {
  const requestDoc = await getAuthorizedCoordinatorRequest(requestId, user);
  const prevReviewStatus = requestDoc.reviewStatus || 'unreviewed';
  const prevStatus = requestDoc.status;
  const now = new Date();

  requestDoc.reviewStatus = reviewStatus;
  if (reviewStatus === 'reviewed') {
    requestDoc.reviewedAt = now;
    requestDoc.verifiedAt = requestDoc.verifiedAt || now;
  } else if (reviewStatus === 'flagged') {
    requestDoc.flaggedAt = now;
    if (canTransition(prevStatus, 'cancelled')) {
      requestDoc.status = 'cancelled';
    }
  }

  await requestDoc.save();

  let cancelledMatchesCount = 0;
  if (reviewStatus === 'flagged') {
    cancelledMatchesCount = await cancelPendingMatchesAndNotify(requestDoc);
  }

  await logAudit({
    actor: user.id,
    role: user.role,
    action: reviewStatus === 'flagged' ? 'request.flagged' : 'request.reviewed',
    entity: 'bloodrequest',
    entityId: requestDoc._id.toString(),
    before: { reviewStatus: prevReviewStatus, status: prevStatus },
    after: {
      reviewStatus,
      status: requestDoc.status,
      ...(cancelledMatchesCount ? { cancelledMatchesCount } : {}),
      ...(note ? { note } : {}),
    },
  });

  emitStatusChangeEvents(requestDoc);

  return {
    requestId: requestDoc._id.toString(),
    status: requestDoc.status,
    reviewStatus: requestDoc.reviewStatus,
    reviewedAt: requestDoc.reviewedAt ? requestDoc.reviewedAt.toISOString() : null,
    flaggedAt: requestDoc.flaggedAt ? requestDoc.flaggedAt.toISOString() : null,
    cancelledMatchesCount,
  };
}

/**
 * Legacy endpoint kept as "mark reviewed" alias per CR-001 §8 (no longer gates donor alerts).
 */
async function verifyRequest(requestId, user) {
  const result = await reviewRequest(requestId, { reviewStatus: 'reviewed' }, user);
  const requestDoc = await BloodRequest.findById(requestId).select('trackingToken').lean();

  if (requestDoc) {
    emitToRoom(`request:${requestDoc.trackingToken}`, 'request:verified', {
      status: result.status,
      reviewStatus: result.reviewStatus,
    });
  }

  return {
    requestId: result.requestId,
    status: result.status,
    reviewStatus: result.reviewStatus,
    verifiedAt: result.reviewedAt,
  };
}

async function updateRequestStatus(requestId, { status, note = '' }, user) {
  const requestDoc = await getAuthorizedCoordinatorRequest(requestId, user);
  const prevStatus = requestDoc.status;

  assertTransition(prevStatus, status);

  requestDoc.status = status;
  await requestDoc.save();

  await logAudit({
    actor: user.id,
    role: user.role,
    action: 'request.status_changed',
    entity: 'bloodrequest',
    entityId: requestDoc._id.toString(),
    before: { status: prevStatus },
    after: { status, ...(note ? { note } : {}) },
  });

  emitStatusChangeEvents(requestDoc);

  if (status === 'donor_search' && BLOOD_GROUPS.includes(requestDoc.bloodGroup)) {
    await matchingService.matchAndNotifyForRequest(requestDoc, user);
  }

  return {
    requestId: requestDoc._id.toString(),
    status: requestDoc.status,
    updatedAt: new Date(requestDoc.updatedAt).toISOString(),
  };
}

async function cancelRequest(requestId, { trackingToken, reason = '' }, { user, headerToken }) {
  const requestDoc = await BloodRequest.findById(requestId);
  if (!requestDoc) {
    throw new AppError(404, 'NOT_FOUND', 'Blood request not found');
  }

  const providedToken = String(headerToken || trackingToken || '').trim();

  if (user) {
    if (user.role !== 'coordinator' || requestDoc.hospitalId?.toString() !== user.hospitalId) {
      throw new AppError(403, 'FORBIDDEN', 'Not authorized to cancel this request');
    }
  } else if (providedToken) {
    if (providedToken !== requestDoc.trackingToken) {
      throw new AppError(403, 'FORBIDDEN', 'Invalid tracking token for this request');
    }
  } else {
    throw new AppError(401, 'UNAUTHENTICATED', 'Authentication or tracking token required');
  }

  const prevStatus = requestDoc.status;
  assertTransition(prevStatus, 'cancelled');

  requestDoc.status = 'cancelled';
  await requestDoc.save();

  await cancelPendingMatchesAndNotify(requestDoc);

  await logAudit({
    actor: user ? user.id : 'guest',
    role: user ? user.role : 'guest',
    action: 'request.cancelled',
    entity: 'bloodrequest',
    entityId: requestDoc._id.toString(),
    before: { status: prevStatus },
    after: { status: 'cancelled', ...(reason ? { reason } : {}) },
  });

  emitStatusChangeEvents(requestDoc);

  return {
    requestId: requestDoc._id.toString(),
    status: requestDoc.status,
    updatedAt: new Date(requestDoc.updatedAt).toISOString(),
  };
}

module.exports = {
  createRequest,
  getRequestByTrackingToken,
  listRequestsForCoordinator,
  getCoordinatorRequestDetail,
  reviewRequest,
  verifyRequest,
  updateRequestStatus,
  cancelRequest,
  buildTrackingSteps,
  generateTrackingToken,
};
