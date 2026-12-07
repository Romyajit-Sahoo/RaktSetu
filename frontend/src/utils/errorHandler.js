export const KNOWN_ERROR_CODES = new Set([
  'VALIDATION_ERROR',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'AI_LOW_CONFIDENCE',
  'RATE_LIMITED',
  'ALERT_COOLDOWN',
  'NO_MATCHING_DONORS',
  'AI_PROVIDER_ERROR',
  'INTERNAL_ERROR',
  'NETWORK_ERROR',
  'TIMEOUT',
  'UNKNOWN_ERROR',
]);

/**
 * Normalized application error safe for UI display without exposing sensitive internals.
 */
export class AppError extends Error {
  constructor({
    code = 'UNKNOWN_ERROR',
    message = '',
    status = 0,
    details = [],
    retryAfterSec = null,
  } = {}) {
    const safeCode = KNOWN_ERROR_CODES.has(code) ? code : 'UNKNOWN_ERROR';
    super(message || safeCode);
    this.name = 'AppError';
    this.code = safeCode;
    this.status = status;
    this.details = Array.isArray(details) ? details : [];
    this.retryAfterSec = typeof retryAfterSec === 'number' ? retryAfterSec : null;
    this.i18nKey = `errors.${safeCode}`;
  }
}

/**
 * Maps HTTP status codes to standard API error codes when the server omits a code.
 * @param {number} status
 * @returns {string}
 */
function mapStatusToCode(status) {
  if (status === 400) return 'VALIDATION_ERROR';
  if (status === 401) return 'UNAUTHENTICATED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 422) return 'AI_LOW_CONFIDENCE';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 502 || status === 503) return 'AI_PROVIDER_ERROR';
  if (status >= 500) return 'INTERNAL_ERROR';
  return 'UNKNOWN_ERROR';
}

/**
 * Normalizes any thrown error or HTTP response payload into an AppError.
 * @param {unknown} err
 * @returns {AppError}
 */
export function normalizeApiError(err) {
  if (err instanceof AppError) {
    return err;
  }

  if (err && typeof err === 'object' && 'status' in err && 'payload' in err) {
    const { status = 0, payload } = err;
    const apiError = payload?.error;
    const code = apiError?.code || mapStatusToCode(status);
    return new AppError({
      code,
      message: apiError?.message || '',
      status,
      details: apiError?.details || [],
      retryAfterSec: apiError?.retryAfterSec ?? payload?.retryAfterSec ?? null,
    });
  }

  if (err && typeof err === 'object' && err.name === 'AbortError') {
    return new AppError({ code: 'TIMEOUT', status: 408 });
  }

  if (err instanceof TypeError) {
    return new AppError({ code: 'NETWORK_ERROR', status: 0 });
  }

  return new AppError({
    code: 'UNKNOWN_ERROR',
    message: err instanceof Error ? err.message : '',
  });
}

/**
 * Returns a localized, user-facing error message using i18next's t function.
 * @param {unknown} err
 * @param {(key: string, fallback?: string) => string} t
 * @returns {string}
 */
export function getErrorMessage(err, t) {
  const normalized = normalizeApiError(err);
  if (typeof t === 'function') {
    return t(normalized.i18nKey, { defaultValue: t('errors.UNKNOWN_ERROR') });
  }
  return normalized.message || normalized.code;
}
