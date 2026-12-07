const adminService = require('../services/admin.service');

async function getPending(_req, res, next) {
  try {
    const data = await adminService.listPendingApprovals();
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function approve(req, res, next) {
  try {
    const data = await adminService.approveEntity(req.params.id, req.body, req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

async function getAuditLogs(req, res, next) {
  try {
    const data = await adminService.getAuditLogs(req.query);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getPending,
  approve,
  getAuditLogs,
};
