const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/user.model');
const { AppError } = require('../middleware/error.middleware');
const { logAudit } = require('./audit.service');

const BCRYPT_SALT_ROUNDS = 10;

// SHA-256 avoids bcrypt's 72-byte truncation limit on long JWT strings.
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function buildUserContext(user) {
  return {
    id: user._id.toString(),
    role: user.role,
    hospitalId: user.hospitalId ? user.hospitalId.toString() : null,
    bloodBankId: user.bloodBankId ? user.bloodBankId.toString() : null,
  };
}

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      hospitalId: user.hospitalId ? user.hospitalId.toString() : null,
      bloodBankId: user.bloodBankId ? user.bloodBankId.toString() : null,
      type: 'access',
    },
    env.jwtSecret,
    { expiresIn: env.jwtAccessExpiresIn }
  );
}

function signRefreshToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      type: 'refresh',
    },
    env.jwtRefreshSecret,
    { expiresIn: env.jwtRefreshExpiresIn }
  );
}

async function registerUser({
  name,
  phone,
  password,
  role,
  hospitalId = null,
  bloodBankId = null,
}) {
  if (role === 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Admin accounts cannot be registered publicly');
  }

  const existing = await User.findOne({ phone }).select('_id').lean();
  if (existing) {
    throw new AppError(409, 'CONFLICT', 'An account with this phone number already exists');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  const status = role === 'donor' ? 'approved' : 'pending';

  const user = await User.create({
    name,
    phone,
    passwordHash,
    role,
    hospitalId: hospitalId || null,
    bloodBankId: bloodBankId || null,
    status,
  });

  await logAudit({
    actor: user._id.toString(),
    role: user.role,
    action: 'user.registered',
    entity: 'user',
    entityId: user._id.toString(),
    before: null,
    after: { role: user.role, status: user.status },
  });

  return {
    userId: user._id.toString(),
    role: user.role,
    status: user.status,
  };
}

async function loginUser({ phone, password }) {
  const user = await User.findOne({ phone });
  if (!user) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid phone or password');
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid phone or password');
  }

  if (user.status !== 'approved') {
    throw new AppError(403, 'FORBIDDEN', 'Account is pending approval or inactive');
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  user.refreshTokenHash = hashToken(refreshToken);
  await user.save();

  await logAudit({
    actor: user._id.toString(),
    role: user.role,
    action: 'user.logged_in',
    entity: 'user',
    entityId: user._id.toString(),
    before: null,
    after: { role: user.role },
  });

  return {
    accessToken,
    refreshToken,
    role: user.role,
    user: buildUserContext(user),
  };
}

async function refreshAccessToken({ refreshToken }) {
  let payload;
  try {
    payload = jwt.verify(refreshToken, env.jwtRefreshSecret);
  } catch {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired refresh token');
  }

  if (!payload || payload.type !== 'refresh' || !payload.sub) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid refresh token payload');
  }

  const user = await User.findById(payload.sub);
  if (!user || user.status !== 'approved' || user.refreshTokenHash !== hashToken(refreshToken)) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Refresh token is no longer valid');
  }

  const accessToken = signAccessToken(user);
  return { accessToken };
}

module.exports = {
  registerUser,
  loginUser,
  refreshAccessToken,
  BCRYPT_SALT_ROUNDS,
};
