const crypto = require('crypto');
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

function parsePositiveIntList(value, fallback) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return fallback;
  const items = trimmed
    .split(',')
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((num) => Number.isFinite(num) && num > 0);
  return items.length > 0 ? items : fallback;
}

function parseProbability(value, fallback) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return fallback;
  const parsed = Number.parseFloat(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : fallback;
}

function parseDelayRangeSec(value, fallbackMin = 5, fallbackMax = 20) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return { minSec: fallbackMin, maxSec: fallbackMax };
  const parts = trimmed.split('-').map((p) => Number.parseFloat(p.trim()));
  if (parts.length === 1 && Number.isFinite(parts[0]) && parts[0] >= 0) {
    return { minSec: parts[0], maxSec: parts[0] };
  }
  if (
    parts.length === 2 &&
    Number.isFinite(parts[0]) &&
    Number.isFinite(parts[1]) &&
    parts[0] >= 0 &&
    parts[1] >= parts[0]
  ) {
    return { minSec: parts[0], maxSec: parts[1] };
  }
  return { minSec: fallbackMin, maxSec: fallbackMax };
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
const isProduction = nodeEnv === 'production';

function resolveJwtSecret(envKey) {
  const configured = parseString(process.env[envKey], '');
  if (configured) {
    return configured;
  }
  if (isProduction) {
    throw new Error(`${envKey} must be configured in production`);
  }
  // Ephemeral per-process secret for keyless local dev/test; never hardcoded.
  return crypto.randomBytes(32).toString('hex');
}

const delayRange = parseDelayRangeSec(process.env.MOCK_RESPONSE_DELAY_SEC, 5, 20);
const rawScenario = parseString(process.env.MOCK_SCENARIO, 'no_stock');
const mockScenario = rawScenario === 'stock_available' ? 'stock_available' : 'no_stock';

const env = Object.freeze({
  nodeEnv,
  isProduction,
  isTest: nodeEnv === 'test',
  port: parsePositiveInt(process.env.PORT, 5000),
  mongodbUri: parseString(process.env.MONGODB_URI, ''),
  jwtSecret: resolveJwtSecret('JWT_SECRET'),
  jwtRefreshSecret: resolveJwtSecret('JWT_REFRESH_SECRET'),
  jwtAccessExpiresIn: parseString(process.env.JWT_ACCESS_EXPIRES_IN, '15m'),
  jwtRefreshExpiresIn: parseString(process.env.JWT_REFRESH_EXPIRES_IN, '7d'),
  clientUrl: parseString(process.env.CLIENT_URL, 'http://localhost:5173'),
  allowedOrigins: parseString(process.env.CLIENT_URL, 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  aiMockMode: parseBoolean(process.env.AI_MOCK_MODE, true),
  mockMode: parseBoolean(process.env.MOCK_MODE, true),
  mockScenario,
  mockAutoRespond: parseBoolean(process.env.MOCK_AUTO_RESPOND, true),
  mockResponseDelayMinSec: delayRange.minSec,
  mockResponseDelayMaxSec: delayRange.maxSec,
  mockWillingRate: parseProbability(process.env.MOCK_WILLING_RATE, 0.6),
  mockSharePhoneRate: parseProbability(process.env.MOCK_SHARE_PHONE_RATE, 0.5),
  alertWaveSize: parsePositiveInt(process.env.ALERT_WAVE_SIZE, 10),
  waveRadiusKm: parsePositiveIntList(process.env.WAVE_RADIUS_KM, [10, 25, 50]),
  alertCooldownMin: parsePositiveInt(process.env.ALERT_COOLDOWN_MIN, 10),
  waveWaitMin: parsePositiveInt(process.env.WAVE_WAIT_MIN, 10),
  alertExpiryMin: parsePositiveInt(process.env.ALERT_EXPIRY_MIN, 60),
  maxAlertsPerDonor24h: parsePositiveInt(process.env.MAX_ALERTS_PER_DONOR_24H, 3),
  maxAlertRequestsPerPhoneDay: parsePositiveInt(process.env.MAX_ALERT_REQUESTS_PER_PHONE_DAY, 3),
  maxAlertRequestsPerIpDay: parsePositiveInt(process.env.MAX_ALERT_REQUESTS_PER_IP_DAY, 5),
  sttProvider: parseString(process.env.STT_PROVIDER, 'whisper-flow'),
  sttModel: parseString(process.env.STT_MODEL, 'whisper-large-v3'),
  sttApiUrl: parseString(process.env.STT_API_URL, ''),
  sttApiKey: parseString(process.env.STT_API_KEY, ''),
  indicConformerUrl: parseString(process.env.INDIC_CONFORMER_URL, ''),
  geminiApiKey: parseString(process.env.GEMINI_API_KEY, ''),
  geminiModel: parseString(process.env.GEMINI_MODEL, 'gemini-2.0-flash'),
  aiConfidenceThreshold: Number.parseFloat(process.env.AI_CONFIDENCE_THRESHOLD || '0.6') || 0.6,
  uploadRetentionHours: parsePositiveInt(process.env.UPLOAD_RETENTION_HOURS, 24),
  vapidPublicKey: parseString(process.env.VAPID_PUBLIC_KEY, ''),
  vapidPrivateKey: parseString(process.env.VAPID_PRIVATE_KEY, ''),
  vapidSubject: parseString(process.env.VAPID_SUBJECT, 'mailto:noreply@raktasetu.local'),
  donorMatchRadiusKm: parsePositiveInt(process.env.DONOR_MATCH_RADIUS_KM, 25),
  deferralDaysMale: parsePositiveInt(process.env.DEFERRAL_DAYS_MALE, 90),
  deferralDaysFemale: parsePositiveInt(process.env.DEFERRAL_DAYS_FEMALE, 120),
  deferralDaysDefault: parsePositiveInt(process.env.DEFERRAL_DAYS_DEFAULT, 90),
  verifyTimeoutMin: parsePositiveInt(process.env.VERIFY_TIMEOUT_MIN, 10),
  donorTimeoutMin: parsePositiveInt(process.env.DONOR_TIMEOUT_MIN, 30),
  stateHelpline: parseString(process.env.STATE_HELPLINE, '104'),
  rateLimitWindowMs: 60 * 1000,
  rateLimitMax: 100,
  authRateLimitWindowMs: 15 * 60 * 1000,
  authRateLimitMax: 10,
  requestRateLimitWindowMs: 60 * 60 * 1000,
  requestRateLimitMax: 5,
  aiRateLimitWindowMs: 60 * 1000,
  aiRateLimitMax: 20,
});

module.exports = env;
