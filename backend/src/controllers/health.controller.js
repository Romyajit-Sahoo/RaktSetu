const env = require('../config/env');
const { getDbStatus } = require('../config/db');

function getHealth(_req, res) {
  return res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      db: getDbStatus(),
      aiMockMode: env.aiMockMode,
      mockMode: env.mockMode,
      mockScenario: env.mockScenario,
    },
  });
}

module.exports = {
  getHealth,
};
