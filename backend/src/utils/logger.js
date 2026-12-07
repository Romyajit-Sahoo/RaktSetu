const pino = require('pino');
const env = require('../config/env');

const logger = pino({
  level: env.isTest ? 'silent' : env.isProduction ? 'info' : 'debug',
  // Defense-in-depth redaction in case an error object carries sensitive fields.
  redact: {
    paths: [
      'req.headers',
      'req.body',
      'req.query',
      'headers',
      'body',
      'query',
      'password',
      'passwordHash',
      'token',
      'accessToken',
      'refreshToken',
      'trackingToken',
      'phone',
      'contactPhone',
      'location',
      'patientLocation',
      'hospitalLocation',
      'coordinates',
      'transcript',
    ],
    censor: '[REDACTED]',
  },
});

module.exports = logger;
