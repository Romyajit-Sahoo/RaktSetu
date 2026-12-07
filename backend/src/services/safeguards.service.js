const BloodRequest = require('../models/bloodRequest.model');
const Notification = require('../models/notification.model');
const alertsConfig = require('../config/alerts');
const env = require('../config/env');
const { AppError } = require('../middleware/error.middleware');

const MS_PER_MIN = 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const TERMINAL_OR_INACTIVE_STATUSES = new Set(['fulfilled', 'cancelled', 'closed']);

/**
 * Normalizes IP and phone strings for daily request-limit checks (never logged).
 */
function normalizeIp(ip) {
  return String(ip || '').trim();
}

function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits ? digits.slice(-10) : '';
}

/**
 * Enforces CR-001 §3 safeguards before dispatching a donor alert wave:
 * - Rejects closed/cancelled/fulfilled/flagged requests (409 CONFLICT)
 * - Enforces wave cooldown / wave wait window (429 ALERT_COOLDOWN with retryAfterSec)
 * - Enforces max wave count (422 NO_MATCHING_DONORS with escalation hint)
 * - Enforces per-phone and per-IP daily limits on distinct alerted requests (429 RATE_LIMITED)
 */
async function checkWaveSafeguards({ requestDoc, ip = '', now = new Date() }) {
  if (
    TERMINAL_OR_INACTIVE_STATUSES.has(requestDoc.status) ||
    requestDoc.reviewStatus === 'flagged'
  ) {
    throw new AppError(409, 'CONFLICT', 'This request is closed, cancelled, or flagged');
  }

  const wavesSent = Array.isArray(requestDoc.alertWaves) ? requestDoc.alertWaves.length : 0;
  const maxWaves = alertsConfig.WAVE_RADIUS_KM.length;

  if (requestDoc.lastAlertAt) {
    const waitMin =
      wavesSent >= 1
        ? Math.max(alertsConfig.ALERT_COOLDOWN_MIN, alertsConfig.WAVE_WAIT_MIN)
        : alertsConfig.ALERT_COOLDOWN_MIN;
    const waitMs = waitMin * MS_PER_MIN;
    const elapsedMs = now.getTime() - new Date(requestDoc.lastAlertAt).getTime();

    if (elapsedMs < waitMs) {
      const retryAfterSec = Math.max(1, Math.ceil((waitMs - elapsedMs) / 1000));
      throw new AppError(
        429,
        'ALERT_COOLDOWN',
        'Please wait before sending another donor alert wave',
        [{ retryAfterSec }]
      );
    }
  }

  if (wavesSent >= maxWaves) {
    throw new AppError(
      422,
      'NO_MATCHING_DONORS',
      'All alert waves have already been sent for this request',
      [{ escalate: true, helpline: env.stateHelpline }]
    );
  }

  // Only count distinct requests (excluding this request if it already triggered an earlier wave)
  const dayCutoff = new Date(now.getTime() - MS_PER_DAY);
  const normalizedPhone = normalizePhone(requestDoc.contactPhone);
  const normalizedIp = normalizeIp(ip);
  const isFirstWaveForRequest = wavesSent === 0;

  if (isFirstWaveForRequest && normalizedPhone) {
    const phoneCount = await BloodRequest.countDocuments({
      _id: { $ne: requestDoc._id },
      'donorAlertsRequestedBy.phone': normalizedPhone,
      lastAlertAt: { $gte: dayCutoff },
    });
    if (phoneCount >= alertsConfig.MAX_ALERT_REQUESTS_PER_PHONE_DAY) {
      throw new AppError(
        429,
        'RATE_LIMITED',
        'Daily limit reached for donor alerts from this phone number'
      );
    }
  }

  if (isFirstWaveForRequest && normalizedIp) {
    const ipCount = await BloodRequest.countDocuments({
      _id: { $ne: requestDoc._id },
      'donorAlertsRequestedBy.ip': normalizedIp,
      lastAlertAt: { $gte: dayCutoff },
    });
    if (ipCount >= alertsConfig.MAX_ALERT_REQUESTS_PER_IP_DAY) {
      throw new AppError(
        429,
        'RATE_LIMITED',
        'Daily limit reached for donor alerts from this network'
      );
    }
  }

  return {
    nextWave: wavesSent + 1,
    radiusKm: alertsConfig.WAVE_RADIUS_KM[wavesSent],
    normalizedIp,
    normalizedPhone,
  };
}

/**
 * Returns the subset of donorIds that have received fewer than MAX_ALERTS_PER_DONOR_24H
 * sent donor-alert notifications in the past 24 hours.
 */
async function filterDonorsUnder24hCap(donorIds, now = new Date()) {
  if (!Array.isArray(donorIds) || donorIds.length === 0) {
    return new Set();
  }

  const dayCutoff = new Date(now.getTime() - MS_PER_DAY);
  const counts = await Notification.aggregate([
    {
      $match: {
        donorId: { $in: donorIds },
        type: { $in: ['donor_alert', 'dashboard'] },
        status: 'sent',
        createdAt: { $gte: dayCutoff },
      },
    },
    {
      $group: {
        _id: '$donorId',
        alertCount: { $sum: 1 },
      },
    },
  ]);

  const countMap = new Map(counts.map((row) => [row._id.toString(), row.alertCount]));
  const eligibleSet = new Set();
  for (const id of donorIds) {
    const key = id.toString();
    if ((countMap.get(key) || 0) < alertsConfig.MAX_ALERTS_PER_DONOR_24H) {
      eligibleSet.add(key);
    }
  }
  return eligibleSet;
}

module.exports = {
  checkWaveSafeguards,
  filterDonorsUnder24hCap,
  normalizePhone,
  normalizeIp,
};
