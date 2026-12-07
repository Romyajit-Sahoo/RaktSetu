const rateLimit = require('express-rate-limit');
const env = require('../config/env');
const { formatErrorResponse } = require('./error.middleware');

function createRateLimiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res
        .status(429)
        .json(
          formatErrorResponse(
            'RATE_LIMITED',
            message || 'Too many requests, please try again later.',
            []
          )
        );
    },
  });
}

// Base API limiter: 100 requests per minute per IP per API_DOCUMENTATION.md section 11.
const baseRateLimiter = createRateLimiter({
  windowMs: env.rateLimitWindowMs,
  max: env.rateLimitMax,
});

module.exports = {
  createRateLimiter,
  baseRateLimiter,
};
