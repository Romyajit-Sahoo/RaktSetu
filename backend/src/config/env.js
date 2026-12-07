const path = require('path');
const dotenv = require('dotenv');

// Load root .env first, then allow backend/.env to fill unset values without crashing if absent.
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function parsePositiveInt(value, fallback) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return fallback;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseBoolean(value, fallback) {
  const trimmed = String(value || '')
    .trim()
    .toLowerCase();
  if (!trimmed) return fallback;
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  return fallback;
}

function parseString(value, fallback = '') {
  const trimmed = String(value || '').trim();
  return trimmed || fallback;
}

const nodeEnv = parseString(process.env.NODE_ENV, 'development');

const env = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: parsePositiveInt(process.env.PORT, 5000),
  mongodbUri: parseString(process.env.MONGODB_URI, ''),
  jwtSecret: parseString(process.env.JWT_SECRET, ''),
  jwtRefreshSecret: parseString(process.env.JWT_REFRESH_SECRET, ''),
  clientUrl: parseString(process.env.CLIENT_URL, 'http://localhost:5173'),
  aiMockMode: parseBoolean(process.env.AI_MOCK_MODE, true),
  verifyTimeoutMin: parsePositiveInt(process.env.VERIFY_TIMEOUT_MIN, 10),
  donorTimeoutMin: parsePositiveInt(process.env.DONOR_TIMEOUT_MIN, 30),
  stateHelpline: parseString(process.env.STATE_HELPLINE, '104'),
  rateLimitWindowMs: 60 * 1000,
  rateLimitMax: 100,
});

module.exports = env;
