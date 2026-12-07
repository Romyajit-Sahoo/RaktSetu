const env = require('../config/env');
const BloodRequest = require('../models/bloodRequest.model');
const Donor = require('../models/donor.model');
const logger = require('../utils/logger');
const { recordDonorResponse } = require('./donorResponse.service');

const activeTimers = new Set();

function randomDelayMs() {
  const minMs = Math.max(0, env.mockResponseDelayMinSec * 1000);
  const maxMs = Math.max(minMs, env.mockResponseDelayMaxSec * 1000);
  return Math.floor(minMs + Math.random() * (maxMs - minMs));
}

function clearMockTimers() {
  for (const timer of activeTimers) {
    clearTimeout(timer);
  }
  activeTimers.clear();
}

/**
 * Schedules simulated donor responses for mock donors using the real donorResponse.service
 * pipeline when MOCK_MODE=true and MOCK_AUTO_RESPOND=true.
 */
function scheduleAutoResponses({ requestId, donors }) {
  if (!env.mockMode || !env.mockAutoRespond || !Array.isArray(donors)) {
    return 0;
  }

  let scheduledCount = 0;

  for (const donor of donors) {
    if (!donor?.isMock) continue;

    const response = Math.random() < env.mockWillingRate ? 'willing' : 'unavailable';
    const sharePhoneWithPatient =
      response === 'willing' ? Math.random() < env.mockSharePhoneRate : false;
    const delayMs = randomDelayMs();

    const timer = setTimeout(async () => {
      activeTimers.delete(timer);
      try {
        const [requestDoc, donorDoc] = await Promise.all([
          BloodRequest.findById(requestId),
          Donor.findById(donor._id),
        ]);
        if (!requestDoc || !donorDoc) return;
        if (['cancelled', 'closed', 'fulfilled'].includes(requestDoc.status)) return;

        await recordDonorResponse({
          donorDoc,
          requestDoc,
          actorUser: { id: donorDoc.userId.toString(), role: 'donor' },
          response,
          sharePhoneWithPatient,
        });
      } catch (err) {
        logger.debug({ errMessage: err.message }, 'Mock auto-responder skipped reply');
      }
    }, delayMs);

    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    activeTimers.add(timer);
    scheduledCount += 1;
  }

  return scheduledCount;
}

module.exports = {
  scheduleAutoResponses,
  clearMockTimers,
};
