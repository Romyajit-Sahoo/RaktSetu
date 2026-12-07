const webpush = require('web-push');
const Notification = require('../models/notification.model');
const env = require('../config/env');
const { emitToRoom } = require('../config/socket');
const logger = require('../utils/logger');

let vapidConfigured = false;

function ensureVapidConfigured() {
  if (vapidConfigured) return true;
  if (!env.vapidPublicKey || !env.vapidPrivateKey) {
    return false;
  }
  webpush.setVapidDetails(env.vapidSubject, env.vapidPublicKey, env.vapidPrivateKey);
  vapidConfigured = true;
  return true;
}

/**
 * Builds the privacy-safe donor alert payload (no patient phone, no patient name,
 * no hospital address beyond general area).
 */
function buildDonorAlertPayload(requestDoc, { expiresAt = null } = {}) {
  return {
    requestRef: requestDoc._id.toString(),
    bloodGroup: requestDoc.bloodGroup,
    component: requestDoc.component,
    area: requestDoc.hospitalName || 'Nearby hospital',
    unreviewed: requestDoc.reviewStatus !== 'reviewed',
    ...(expiresAt ? { expiresAt: new Date(expiresAt).toISOString() } : {}),
  };
}

/**
 * Sends a Socket.IO alert and (when not in mock mode) optional Web Push notification
 * to a matched consenting donor, persisting a Notification record for cap tracking.
 */
async function sendDonorAlert(donor, requestDoc, { expiresAt = null } = {}) {
  const payload = buildDonorAlertPayload(requestDoc, { expiresAt });
  const recipientUserId = donor.userId;
  const now = new Date();

  const channel = env.mockMode ? 'mock' : 'socket';
  const alertNotification = await Notification.create({
    type: 'donor_alert',
    recipient: recipientUserId,
    donorId: donor._id,
    requestId: requestDoc._id,
    channel,
    status: 'sent',
    sentAt: now,
  });

  emitToRoom(`donor:${donor._id.toString()}`, 'donor:alert', payload);

  let pushSent = false;
  if (!env.mockMode && donor.pushSubscription && ensureVapidConfigured()) {
    const pushDoc = await Notification.create({
      type: 'web_push',
      recipient: recipientUserId,
      donorId: donor._id,
      requestId: requestDoc._id,
      channel: 'push',
      status: 'pending',
    });

    try {
      await webpush.sendNotification(
        donor.pushSubscription,
        JSON.stringify({
          title: 'RaktaSetu',
          body: `${payload.bloodGroup} blood needed near ${payload.area}. Can you help? Tap to reply.`,
          data: payload,
        })
      );
      pushDoc.status = 'sent';
      pushDoc.sentAt = new Date();
      await pushDoc.save();
      pushSent = true;
    } catch (err) {
      pushDoc.status = 'failed';
      await pushDoc.save();
      logger.warn({ errMessage: err.message }, 'Web push delivery failed for donor alert');
    }
  }

  return {
    notificationId: alertNotification._id.toString(),
    channel,
    pushSent,
    payload,
  };
}

module.exports = {
  buildDonorAlertPayload,
  sendDonorAlert,
  ensureVapidConfigured,
};
