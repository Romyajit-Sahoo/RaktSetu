export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const BLOOD_COMPONENTS = [
  { value: 'whole_blood', icon: '🩸' },
  { value: 'prbc', icon: '🔴' },
  { value: 'platelets', icon: '🟡' },
  { value: 'plasma', icon: '💧' },
];

export const URGENCY_LEVELS = ['critical', 'urgent', 'planned'];

export const URGENCY_PRIORITY = {
  critical: 0,
  urgent: 1,
  planned: 2,
};

export const QUICK_UNIT_OPTIONS = [1, 2, 3, 4, 5, 6];

export const TRACKING_STEPS_ORDER = [
  'received',
  'banks_searched',
  'coordinator_notified',
  'arrangement',
  'completed',
];

export const COORDINATOR_STATUS_OPTIONS = [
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
];
