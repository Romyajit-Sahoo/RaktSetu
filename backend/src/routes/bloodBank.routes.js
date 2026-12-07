const express = require('express');
const bloodBankController = require('../controllers/bloodBank.controller');
const validate = require('../middleware/validate.middleware');
const { requireAuth } = require('../middleware/auth.middleware');
const { requireRole } = require('../middleware/role.middleware');
const {
  bloodBankSearchQuerySchema,
  confirmRequestIdParamSchema,
  confirmAvailabilitySchema,
} = require('../validators/bloodBank.validator');

const router = express.Router();

router.get('/search', validate({ query: bloodBankSearchQuerySchema }), bloodBankController.search);

router.get('/mine', requireAuth, requireRole('bloodbank'), bloodBankController.getMine);

router.post(
  '/requests/:requestId/confirm',
  requireAuth,
  requireRole('bloodbank'),
  validate({ params: confirmRequestIdParamSchema, body: confirmAvailabilitySchema }),
  bloodBankController.confirmForRequest
);

module.exports = router;
