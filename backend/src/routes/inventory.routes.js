const express = require('express');
const bloodBankController = require('../controllers/bloodBank.controller');
const validate = require('../middleware/validate.middleware');
const { requireAuth } = require('../middleware/auth.middleware');
const { requireRole } = require('../middleware/role.middleware');
const { updateInventorySchema } = require('../validators/bloodBank.validator');

const router = express.Router();

router.put(
  '/',
  requireAuth,
  requireRole('bloodbank'),
  validate(updateInventorySchema),
  bloodBankController.updateInventory
);

module.exports = router;
