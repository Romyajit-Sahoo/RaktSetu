const fs = require('fs/promises');
const cron = require('node-cron');
const Upload = require('../models/upload.model');
const { logAudit } = require('../services/audit.service');
const logger = require('../utils/logger');

let retentionTask = null;

/**
 * Deletes expired slip upload files and their Upload records based on deleteAfter.
 */
async function cleanupExpiredUploads(now = new Date()) {
  const expired = await Upload.find({ deleteAfter: { $lte: now } }).lean();
  if (expired.length === 0) {
    return { removedCount: 0 };
  }

  for (const item of expired) {
    if (item.privatePath) {
      await fs.unlink(item.privatePath).catch(() => {});
    }
  }

  const ids = expired.map((item) => item._id);
  await Upload.deleteMany({ _id: { $in: ids } });

  await logAudit({
    actor: 'system',
    role: 'system',
    action: 'upload.expired_cleaned',
    entity: 'upload',
    entityId: 'retention-job',
    before: null,
    after: { removedCount: expired.length },
  });

  return { removedCount: expired.length };
}

function startRetentionJob() {
  if (retentionTask) return retentionTask;

  retentionTask = cron.schedule('0 * * * *', async () => {
    try {
      const result = await cleanupExpiredUploads();
      if (result.removedCount > 0) {
        logger.info(result, 'Expired upload retention cleanup completed');
      }
    } catch (err) {
      logger.error({ errMessage: err.message }, 'Upload retention cleanup failed');
    }
  });

  return retentionTask;
}

function stopRetentionJob() {
  if (retentionTask) {
    retentionTask.stop();
    retentionTask = null;
  }
}

module.exports = {
  cleanupExpiredUploads,
  startRetentionJob,
  stopRetentionJob,
};
