const RETRYABLE_HTTP_STATUSES = new Set([429, 503]);

/**
 * Throws a retryable error when an upstream AI HTTP response returns 429 or 503.
 */
function throwIfRetryableStatus(response, providerLabel = 'AI provider') {
  if (RETRYABLE_HTTP_STATUSES.has(response.status)) {
    const retryErr = new Error(`${providerLabel} temporary error (${response.status})`);
    retryErr.status = response.status;
    throw retryErr;
  }
}

/**
 * Retries an async operation when HTTP 429, 503, or custom retryable errors occur,
 * using exponential backoff.
 */
async function withRetry(fn, { maxRetries = 2, baseDelayMs = 150, shouldRetry } = {}) {
  let attempt = 0;
  let lastError;

  while (attempt <= maxRetries) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      const status = err?.status ?? err?.statusCode;
      const retryable =
        typeof shouldRetry === 'function' ? shouldRetry(err) : RETRYABLE_HTTP_STATUSES.has(status);
      if (!retryable || attempt >= maxRetries) {
        throw err;
      }
      const delayMs = baseDelayMs * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt += 1;
    }
  }

  throw lastError;
}

module.exports = {
  withRetry,
  throwIfRetryableStatus,
  RETRYABLE_HTTP_STATUSES,
};
