const rateLimit = require('express-rate-limit');
const env = require('../config/env');
const { formatErrorResponse } = require('./error.middleware');

function createRateLimiter({ windowMs, max, message, keyGenerator, skip, validate }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    ...(keyGenerator ? { keyGenerator } : {}),
    ...(skip ? { skip } : {}),
    ...(validate ? { validate } : {}),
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

// Auth limiters: 10 requests per 15 minutes per IP per route (login vs registration).
function createAuthRateLimiter() {
  return createRateLimiter({
    windowMs: env.authRateLimitWindowMs,
    max: env.authRateLimitMax,
    message: 'Too many authentication attempts, please try again later.',
  });
}

const loginRateLimiter = createAuthRateLimiter();
const registerRateLimiter = createAuthRateLimiter();

function normalizePhone(phone) {
  return String(phone || '').replace(/\D/g, '');
}

// Blood request creation limiters: 5 per hour per IP AND per normalized phone key.
const requestCreateIpLimiter = createRateLimiter({
  windowMs: env.requestRateLimitWindowMs,
  max: env.requestRateLimitMax,
  message: 'Too many blood requests from this network. Please wait before submitting again.',
});

const requestCreatePhoneLimiter = createRateLimiter({
  windowMs: env.requestRateLimitWindowMs,
  max: env.requestRateLimitMax,
  validate: { ip: false },
  skip: (req) => !normalizePhone(req.body?.contactPhone),
  keyGenerator: (req) => `phone:${normalizePhone(req.body?.contactPhone).slice(-10)}`,
  message: 'Too many blood requests for this phone number. Please wait before submitting again.',
});

// AI endpoint limiter: 20 requests per minute per IP per API_DOCUMENTATION.md section 11.
const aiRateLimiter = createRateLimiter({
  windowMs: env.aiRateLimitWindowMs,
  max: env.aiRateLimitMax,
  message: 'Too many voice or image requests. Please wait a moment or use buttons.',
});

module.exports = {
  createRateLimiter,
  baseRateLimiter,
  loginRateLimiter,
  registerRateLimiter,
  requestCreateIpLimiter,
  requestCreatePhoneLimiter,
  aiRateLimiter,
};
