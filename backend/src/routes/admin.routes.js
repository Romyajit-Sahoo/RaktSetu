const express = require('express');
const validate = require('../middleware/validate.middleware');
const { requireAuth } = require('../middleware/auth.middleware');
const { requireRole } = require('../middleware/role.middleware');
const {
  approveIdParamSchema,
  approveBodySchema,
  auditLogsQuerySchema,
} = require('../validators/admin.validator');
const adminController = require('../controllers/admin.controller');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

router.get('/pending', adminController.getPending);

router.patch(
  '/approve/:id',
  validate({ params: approveIdParamSchema, body: approveBodySchema }),
  adminController.approve
);

router.get('/audit-logs', validate({ query: auditLogsQuerySchema }), adminController.getAuditLogs);

module.exports = router;
