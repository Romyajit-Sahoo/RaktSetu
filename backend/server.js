const http = require('http');
const app = require('./app');
const env = require('./src/config/env');
const { connectDB, disconnectDB } = require('./src/config/db');
const { initSocket } = require('./src/sockets');
const { startEscalationJob, stopEscalationJob } = require('./src/jobs/escalation.job');
const { startRetentionJob, stopRetentionJob } = require('./src/jobs/retention.job');
const { startAlertWaveJob, stopAlertWaveJob } = require('./src/jobs/alertWave.job');
const logger = require('./src/utils/logger');

let server;
let io;

async function startServer() {
  await connectDB();

  server = http.createServer(app);
  io = initSocket(server);
  startEscalationJob();
  startRetentionJob();
  startAlertWaveJob();
  server.listen(env.port, () => {
    logger.info(
      { port: env.port, env: env.nodeEnv, aiMockMode: env.aiMockMode },
      'RaktaSetu backend listening'
    );
  });
}

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down server');
  stopEscalationJob();
  stopRetentionJob();
  stopAlertWaveJob();
  if (io) {
    await new Promise((resolve) => io.close(resolve));
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (err) => {
  logger.error(
    { errMessage: err instanceof Error ? err.message : String(err) },
    'Unhandled promise rejection'
  );
});

startServer();
