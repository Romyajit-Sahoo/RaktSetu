const express = require('express');
const validate = require('../middleware/validate.middleware');
const { requireAuth, optionalAuth } = require('../middleware/auth.middleware');
const { requireRole } = require('../middleware/role.middleware');
const {
  requestCreateIpLimiter,
  requestCreatePhoneLimiter,
} = require('../middleware/rateLimit.middleware');
const {
  createRequestSchema,
  trackingTokenParamSchema,
  requestIdParamSchema,
  listRequestsQuerySchema,
  updateStatusSchema,
  reviewRequestSchema,
  cancelRequestSchema,
} = require('../validators/request.validator');
const requestController = require('../controllers/request.controller');

const router = express.Router();

router.get(
  '/',
  requireAuth,
  requireRole('coordinator'),
  validate({ query: listRequestsQuerySchema }),
  requestController.list
);

router.post(
  '/',
  requestCreateIpLimiter,
  validate(createRequestSchema),
  requestCreatePhoneLimiter,
  requestController.create
);

router.post(
  '/:trackingToken/donor-alerts',
  validate({ params: trackingTokenParamSchema }),
  requestController.triggerDonorAlerts
);

router.get(
  '/:trackingToken/donor-responses',
  validate({ params: trackingTokenParamSchema }),
  requestController.getDonorResponses
);

router.get(
  '/:id/detail',
  requireAuth,
  requireRole('coordinator'),
  validate({ params: requestIdParamSchema }),
  requestController.getDetail
);

router.patch(
  '/:id/review',
  requireAuth,
  requireRole('coordinator'),
  validate({ params: requestIdParamSchema, body: reviewRequestSchema }),
  requestController.review
);

router.post(
  '/:id/verify',
  requireAuth,
  requireRole('coordinator'),
  validate({ params: requestIdParamSchema }),
  requestController.verify
);

router.patch(
  '/:id/status',
  requireAuth,
  requireRole('coordinator'),
  validate({ params: requestIdParamSchema, body: updateStatusSchema }),
  requestController.updateStatus
);

router.post(
  '/:id/cancel',
  optionalAuth,
  validate({ params: requestIdParamSchema, body: cancelRequestSchema }),
  requestController.cancel
);

router.get(
  '/:trackingToken',
  validate({ params: trackingTokenParamSchema }),
  requestController.getByTrackingToken
);

module.exports = router;
