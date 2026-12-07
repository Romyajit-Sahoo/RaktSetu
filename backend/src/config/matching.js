const env = require('./env');

// Preliminary blood-group compatibility rules per component (configurable).
// Final donor screening and cross-matching are always performed by qualified professionals.
const RBC_COMPATIBILITY = Object.freeze({
  'O-': ['O-'],
  'O+': ['O+', 'O-'],
  'A-': ['A-', 'O-'],
  'A+': ['A+', 'A-', 'O+', 'O-'],
  'B-': ['B-', 'O-'],
  'B+': ['B+', 'B-', 'O+', 'O-'],
  'AB-': ['AB-', 'A-', 'B-', 'O-'],
  'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'],
});

const PLASMA_COMPATIBILITY = Object.freeze({
  'O-': ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'],
  'O+': ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'],
  'A-': ['A+', 'A-', 'AB+', 'AB-'],
  'A+': ['A+', 'A-', 'AB+', 'AB-'],
  'B-': ['B+', 'B-', 'AB+', 'AB-'],
  'B+': ['B+', 'B-', 'AB+', 'AB-'],
  'AB-': ['AB+', 'AB-'],
  'AB+': ['AB+', 'AB-'],
});

const COMPONENT_COMPATIBILITY = Object.freeze({
  whole_blood: RBC_COMPATIBILITY,
  prbc: RBC_COMPATIBILITY,
  platelets: RBC_COMPATIBILITY,
  plasma: PLASMA_COMPATIBILITY,
  unknown: RBC_COMPATIBILITY,
});

function getCompatibleDonorGroups(bloodGroup, component = 'whole_blood') {
  const table = COMPONENT_COMPATIBILITY[component] || RBC_COMPATIBILITY;
  return table[bloodGroup] || [];
}

function getDeferralDaysForSex(sex) {
  if (sex === 'female') return env.deferralDaysFemale;
  if (sex === 'male') return env.deferralDaysMale;
  return env.deferralDaysDefault;
}

module.exports = {
  RBC_COMPATIBILITY,
  PLASMA_COMPATIBILITY,
  COMPONENT_COMPATIBILITY,
  getCompatibleDonorGroups,
  getDeferralDaysForSex,
};
