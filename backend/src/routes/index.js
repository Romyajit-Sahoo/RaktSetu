const express = require('express');
const env = require('../config/env');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.routes');
const requestRoutes = require('./request.routes');
const bloodBankRoutes = require('./bloodBank.routes');
const inventoryRoutes = require('./inventory.routes');
const donorRoutes = require('./donor.routes');
const hospitalRoutes = require('./hospital.routes');
const aiRoutes = require('./ai.routes');
const adminRoutes = require('./admin.routes');
const devRoutes = require('./dev.routes');

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/requests', requestRoutes);
router.use('/bloodbanks', bloodBankRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/donors', donorRoutes);
router.use('/hospitals', hospitalRoutes);
router.use('/ai', aiRoutes);
router.use('/admin', adminRoutes);

if (env.mockMode) {
  router.use('/dev', devRoutes);
}

module.exports = router;
