const express = require('express');
const validate = require('../middleware/validate.middleware');
const { requireAuth } = require('../middleware/auth.middleware');
const { requireRole } = require('../middleware/role.middleware');
const {
  registerDonorSchema,
  updateConsentSchema,
  updateAvailabilitySchema,
  donorIdParamSchema,
  matchRequestIdParamSchema,
  donorResponseSchema,
  pushSubscriptionSchema,
} = require('../validators/donor.validator');
const donorController = require('../controllers/donor.controller');

const router = express.Router();

router.get('/vapid-public-key', donorController.getVapidPublicKey);

router.get('/me', requireAuth, requireRole('donor'), donorController.getMe);

router.post(
  '/register',
  requireAuth,
  requireRole('donor'),
  validate(registerDonorSchema),
  donorController.register
);

router.patch(
  '/consent',
  requireAuth,
  requireRole('donor'),
  validate(updateConsentSchema),
  donorController.updateConsent
);

router.patch(
  '/availability',
  requireAuth,
  requireRole('donor'),
  validate(updateAvailabilitySchema),
  donorController.updateAvailability
);

router.post(
  '/push-subscription',
  requireAuth,
  requireRole('donor'),
  validate(pushSubscriptionSchema),
  donorController.savePushSubscription
);

router.post(
  '/:id/response',
  requireAuth,
  requireRole('donor'),
  validate({ params: donorIdParamSchema, body: donorResponseSchema }),
  donorController.respond
);

router.get(
  '/matches/:requestId',
  requireAuth,
  requireRole('coordinator'),
  validate({ params: matchRequestIdParamSchema }),
  donorController.getMatches
);

module.exports = router;
