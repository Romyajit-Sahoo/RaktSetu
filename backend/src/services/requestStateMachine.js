const { AppError } = require('../middleware/error.middleware');
const { REQUEST_STATUSES } = require('../utils/constants');

/**
 * CR-001 §5.5 request status state machine:
 * submitted -> bank_search -> donor_search -> donor_responded ->
 * hospital_coordination -> medical_screening -> fulfilled
 * Side states: escalated, cancelled, closed.
 * Hospital review uses parallel `reviewStatus` and no longer gates donor_search.
 */
const ALLOWED_TRANSITIONS = Object.freeze({
  submitted: ['bank_search', 'donor_search', 'cancelled'],
  bank_search: [
    'donor_search',
    'donor_responded',
    'hospital_coordination',
    'fulfilled',
    'escalated',
    'cancelled',
  ],
  donor_search: ['donor_responded', 'hospital_coordination', 'escalated', 'cancelled'],
  donor_responded: [
    'donor_search',
    'hospital_coordination',
    'medical_screening',
    'fulfilled',
    'escalated',
    'cancelled',
  ],
  hospital_coordination: ['medical_screening', 'fulfilled', 'escalated', 'cancelled'],
  medical_screening: ['fulfilled', 'hospital_coordination', 'escalated', 'cancelled'],
  fulfilled: ['closed'],
  escalated: [
    'bank_search',
    'donor_search',
    'donor_responded',
    'hospital_coordination',
    'medical_screening',
    'fulfilled',
    'cancelled',
    'closed',
  ],
  cancelled: ['closed'],
  closed: [],
});

function canTransition(fromStatus, toStatus) {
  if (!REQUEST_STATUSES.includes(fromStatus) || !REQUEST_STATUSES.includes(toStatus)) {
    return false;
  }
  const allowed = ALLOWED_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

function assertTransition(fromStatus, toStatus) {
  if (!canTransition(fromStatus, toStatus)) {
    throw new AppError(
      409,
      'CONFLICT',
      `Invalid status transition from '${fromStatus}' to '${toStatus}'`
    );
  }
}

function getAllowedNextStatuses(status) {
  return ALLOWED_TRANSITIONS[status] ? [...ALLOWED_TRANSITIONS[status]] : [];
}

module.exports = {
  ALLOWED_TRANSITIONS,
  canTransition,
  assertTransition,
  getAllowedNextStatuses,
};
