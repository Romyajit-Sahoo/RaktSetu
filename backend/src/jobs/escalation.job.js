const cron = require('node-cron');
const logger = require('../utils/logger');
const { runEscalationCheck } = require('../services/escalation.service');

let escalationTask = null;

function startEscalationJob() {
  if (escalationTask) return escalationTask;

  escalationTask = cron.schedule('* * * * *', async () => {
    try {
      const result = await runEscalationCheck();
      if (result.verifyEscalated > 0 || result.donorEscalated > 0) {
        logger.info(result, 'Escalation job processed overdue requests');
      }
    } catch (err) {
      logger.error({ errMessage: err.message }, 'Escalation job error');
    }
  });

  return escalationTask;
}

function stopEscalationJob() {
  if (escalationTask) {
    escalationTask.stop();
    escalationTask = null;
  }
}

module.exports = {
  startEscalationJob,
  stopEscalationJob,
};
