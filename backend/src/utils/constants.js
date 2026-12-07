const ROLES = Object.freeze(['donor', 'coordinator', 'bloodbank', 'admin']);

const USER_STATUSES = Object.freeze(['pending', 'approved', 'rejected']);

const BLOOD_GROUPS = Object.freeze(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);

const REQUEST_BLOOD_GROUPS = Object.freeze([...BLOOD_GROUPS, 'unknown']);

const COMPONENTS = Object.freeze(['whole_blood', 'prbc', 'platelets', 'plasma']);

const REQUEST_COMPONENTS = Object.freeze([...COMPONENTS, 'unknown']);

const URGENCY_LEVELS = Object.freeze(['critical', 'urgent', 'planned']);

const REQUEST_STATUSES = Object.freeze([
  'submitted',
  'bank_search',
  'donor_search',
  'donor_responded',
  'hospital_coordination',
  'medical_screening',
  'fulfilled',
  'escalated',
  'cancelled',
  'closed',
]);

const REVIEW_STATUSES = Object.freeze(['unreviewed', 'reviewed', 'flagged']);

const CREATED_VIA = Object.freeze(['voice', 'photo', 'form', 'helper']);

const LANGUAGES = Object.freeze(['or', 'hi', 'en']);

const MATCH_STATUSES = Object.freeze([
  'notified',
  'willing',
  'unavailable',
  'expired',
  'cancelled',
]);

const CONSENT_TYPES = Object.freeze(['contact', 'location', 'notifications']);

const DONOR_STATUSES = Object.freeze(['active', 'inactive', 'suspended']);

const DONOR_SEX_OPTIONS = Object.freeze(['male', 'female', 'other', 'unspecified']);

const NOTIFICATION_TYPES = Object.freeze(['web_push', 'dashboard', 'escalation', 'donor_alert']);

const NOTIFICATION_CHANNELS = Object.freeze(['push', 'socket', 'mock']);

const NOTIFICATION_STATUSES = Object.freeze(['pending', 'sent', 'failed', 'skipped']);

const UPLOAD_TYPES = Object.freeze(['slip_photo']);

module.exports = {
  ROLES,
  USER_STATUSES,
  BLOOD_GROUPS,
  REQUEST_BLOOD_GROUPS,
  COMPONENTS,
  REQUEST_COMPONENTS,
  URGENCY_LEVELS,
  REQUEST_STATUSES,
  REVIEW_STATUSES,
  CREATED_VIA,
  LANGUAGES,
  MATCH_STATUSES,
  CONSENT_TYPES,
  DONOR_STATUSES,
  DONOR_SEX_OPTIONS,
  NOTIFICATION_TYPES,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_STATUSES,
  UPLOAD_TYPES,
};
