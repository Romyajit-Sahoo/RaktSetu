const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/user.model');
const { AppError } = require('./error.middleware');

async function resolveUserFromAuthHeader(authHeader) {
  const [scheme, token] = String(authHeader || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid authorization token');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired access token');
  }

  if (!payload || payload.type !== 'access' || !payload.sub) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid access token payload');
  }

  // Select only non-PII fields; never attach phone, name, or passwordHash.
  const user = await User.findById(payload.sub).select('role status hospitalId bloodBankId').lean();
  if (!user || user.status !== 'approved') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Account is not active or authorized');
  }

  return {
    id: user._id.toString(),
    role: user.role,
    status: user.status,
    hospitalId: user.hospitalId ? user.hospitalId.toString() : null,
    bloodBankId: user.bloodBankId ? user.bloodBankId.toString() : null,
  };
}

/**
 * Verifies the Bearer JWT access token and attaches non-PII user context to req.user.
 */
async function requireAuth(req, _res, next) {
  try {
    req.user = await resolveUserFromAuthHeader(req.headers.authorization);
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Attaches req.user when a Bearer token is supplied; allows guest fallback when omitted.
 */
async function optionalAuth(req, _res, next) {
  if (!req.headers.authorization) {
    return next();
  }
  try {
    req.user = await resolveUserFromAuthHeader(req.headers.authorization);
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  requireAuth,
  optionalAuth,
};
