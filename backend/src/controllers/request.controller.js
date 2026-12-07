const requestService = require('../services/request.service');
const donorAlertService = require('../services/donorAlert.service');
const donorResponseService = require('../services/donorResponse.service');

async function create(req, res, next) {
  try {
    const data = await requestService.createRequest(req.body, req.user || null);
    return res.status(201).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function getByTrackingToken(req, res, next) {
  try {
    const data = await requestService.getRequestByTrackingToken(req.params.trackingToken);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function triggerDonorAlerts(req, res, next) {
  try {
    const data = await donorAlertService.triggerDonorAlertWave(req.params.trackingToken, {
      ip: req.ip,
    });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function getDonorResponses(req, res, next) {
  try {
    const data = await donorResponseService.getPatientDonorResponses(req.params.trackingToken);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function list(req, res, next) {
  try {
    const data = await requestService.listRequestsForCoordinator(req.query, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function getDetail(req, res, next) {
  try {
    const data = await requestService.getCoordinatorRequestDetail(req.params.id, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function review(req, res, next) {
  try {
    const data = await requestService.reviewRequest(req.params.id, req.body, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function verify(req, res, next) {
  try {
    const data = await requestService.verifyRequest(req.params.id, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const data = await requestService.updateRequestStatus(req.params.id, req.body, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function cancel(req, res, next) {
  try {
    const data = await requestService.cancelRequest(req.params.id, req.body, {
      user: req.user || null,
      headerToken: req.headers['x-tracking-token'],
    });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  create,
  getByTrackingToken,
  triggerDonorAlerts,
  getDonorResponses,
  list,
  getDetail,
  review,
  verify,
  updateStatus,
  cancel,
};
