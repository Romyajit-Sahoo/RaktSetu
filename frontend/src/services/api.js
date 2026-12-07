import {
  clearAuthSession,
  getAccessToken,
  getRefreshToken,
  notifySessionExpired,
  updateAccessToken,
} from '../utils/authStorage';
import { AppError, normalizeApiError } from '../utils/errorHandler';

const DEFAULT_BASE_URL = '/api/v1';
const DEFAULT_TIMEOUT_MS = 15000;
const AUTH_NO_REFRESH_PATHS = new Set(['/auth/login', '/auth/register', '/auth/refresh']);

let inflightRefreshPromise = null;

function getBaseUrl() {
  return import.meta.env.VITE_API_BASE_URL || DEFAULT_BASE_URL;
}

async function parseJsonSafe(response) {
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return null;
  }
  return response.json().catch(() => null);
}

/**
 * Attempts to refresh the access token once using the stored refresh token.
 * Deduplicates concurrent refresh attempts.
 * @returns {Promise<string | null>}
 */
async function refreshAccessTokenOnce() {
  if (inflightRefreshPromise) {
    return inflightRefreshPromise;
  }

  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    return null;
  }

  inflightRefreshPromise = (async () => {
    try {
      const response = await fetch(`${getBaseUrl()}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      const payload = await parseJsonSafe(response);
      const newAccessToken = payload?.data?.accessToken;
      if (!response.ok || payload?.success === false || !newAccessToken) {
        return null;
      }
      updateAccessToken(newAccessToken);
      return newAccessToken;
    } catch {
      return null;
    } finally {
      inflightRefreshPromise = null;
    }
  })();

  return inflightRefreshPromise;
}

/**
 * Executes an HTTP request against the RaktaSetu API and returns parsed `data`.
 * Automatically tries POST /auth/refresh once on 401 before clearing session.
 * Throws a normalized AppError on network failure, timeout, or non-2xx responses.
 * @param {string} path
 * @param {RequestInit & { timeoutMs?: number, skipAuthRefresh?: boolean }} [options]
 * @returns {Promise<any>}
 */
export async function request(path, options = {}) {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    headers: customHeaders = {},
    body,
    skipAuthRefresh = false,
    ...rest
  } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const headers = new Headers(customHeaders);
  const token = getAccessToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (!isFormData && body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${getBaseUrl()}${normalizedPath}`;

  try {
    const response = await fetch(url, {
      ...rest,
      headers,
      body:
        !isFormData && body !== undefined && typeof body !== 'string' ? JSON.stringify(body) : body,
      signal: controller.signal,
    });

    if (response.status === 401 && !skipAuthRefresh && !AUTH_NO_REFRESH_PATHS.has(normalizedPath)) {
      const refreshedToken = await refreshAccessTokenOnce();
      if (refreshedToken) {
        const retryHeaders = new Headers(customHeaders);
        retryHeaders.set('Authorization', `Bearer ${refreshedToken}`);
        return request(path, {
          ...options,
          headers: retryHeaders,
          skipAuthRefresh: true,
        });
      }
      clearAuthSession();
      notifySessionExpired();
    }

    const payload = await parseJsonSafe(response);

    if (!response.ok || payload?.success === false) {
      throw normalizeApiError({ status: response.status, payload });
    }

    return payload && 'data' in payload ? payload.data : payload;
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw normalizeApiError(err);
  } finally {
    clearTimeout(timeoutId);
  }
}

export const api = {
  get: (path, options) => request(path, { ...options, method: 'GET' }),
  post: (path, body, options) => request(path, { ...options, method: 'POST', body }),
  put: (path, body, options) => request(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options) => request(path, { ...options, method: 'PATCH', body }),
  delete: (path, options) => request(path, { ...options, method: 'DELETE' }),
};

/**
 * Checks backend connectivity via GET /api/v1/health.
 * @returns {Promise<{ status: string, db?: string, aiMockMode?: boolean }>}
 */
export async function checkHealth() {
  return api.get('/health', { timeoutMs: 5000, skipAuthRefresh: true });
}

export default api;
