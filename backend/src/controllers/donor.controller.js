const env = require('../config/env');
const donorService = require('../services/donor.service');

async function register(req, res, next) {
  try {
    const data = await donorService.registerDonorProfile(req.user, req.body);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function getMe(req, res, next) {
  try {
    const data = await donorService.getMyDonorDashboard(req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function updateConsent(req, res, next) {
  try {
    const data = await donorService.updateDonorConsent(req.user, req.body);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function updateAvailability(req, res, next) {
  try {
    const data = await donorService.updateDonorAvailability(req.user, req.body.availability);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function savePushSubscription(req, res, next) {
  try {
    const data = await donorService.savePushSubscription(req.user, req.body);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

function getVapidPublicKey(_req, res) {
  return res.status(200).json({
    success: true,
    data: { publicKey: env.vapidPublicKey || null },
  });
}

async function respond(req, res, next) {
  try {
    const data = await donorService.respondToAlert(req.user, req.params.id, req.body);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function getMatches(req, res, next) {
  try {
    const data = await donorService.getMatchesForRequest(req.params.requestId, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  getMe,
  updateConsent,
  updateAvailability,
  savePushSubscription,
  getVapidPublicKey,
  respond,
  getMatches,
};
