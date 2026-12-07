const env = require('./env');

module.exports = Object.freeze({
  ALERT_WAVE_SIZE: env.alertWaveSize,
  WAVE_RADIUS_KM: env.waveRadiusKm,
  ALERT_COOLDOWN_MIN: env.alertCooldownMin,
  WAVE_WAIT_MIN: env.waveWaitMin,
  ALERT_EXPIRY_MIN: env.alertExpiryMin,
  MAX_ALERTS_PER_DONOR_24H: env.maxAlertsPerDonor24h,
  MAX_ALERT_REQUESTS_PER_PHONE_DAY: env.maxAlertRequestsPerPhoneDay,
  MAX_ALERT_REQUESTS_PER_IP_DAY: env.maxAlertRequestsPerIpDay,
  DEFERRAL_DAYS_DEFAULT: env.deferralDaysDefault,
});
