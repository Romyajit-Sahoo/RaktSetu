import api, { checkHealth } from '../services/api';
import { AppError, getErrorMessage, normalizeApiError } from '../utils/errorHandler';
import {
  clearAuthSession,
  getAccessToken,
  getAuthSession,
  SESSION_EXPIRED_EVENT,
  setAuthSession,
} from '../utils/authStorage';

describe('API client and errorHandler', () => {
  beforeEach(() => {
    clearAuthSession();
    vi.restoreAllMocks();
  });

  it('checkHealth calls /api/v1/health and returns response data', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: { status: 'ok', db: 'disconnected', aiMockMode: true },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const data = await checkHealth();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/health');
    expect(data).toEqual({ status: 'ok', db: 'disconnected', aiMockMode: true });
  });

  it('attaches Bearer token when session exists and normalizes API errors', async () => {
    setAuthSession({ accessToken: 'synthetic-jwt', role: 'donor' });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid field', details: [] },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.get('/requests/bad')).rejects.toMatchObject({
      name: 'AppError',
      code: 'VALIDATION_ERROR',
      status: 400,
      i18nKey: 'errors.VALIDATION_ERROR',
    });

    const sentHeaders = fetchMock.mock.calls[0][1].headers;
    expect(sentHeaders.get('Authorization')).toBe('Bearer synthetic-jwt');
  });

  it('maps network and timeout errors safely', () => {
    const netErr = normalizeApiError(new TypeError('Failed to fetch'));
    expect(netErr).toBeInstanceOf(AppError);
    expect(netErr.code).toBe('NETWORK_ERROR');

    const timeoutErr = normalizeApiError({ name: 'AbortError' });
    expect(timeoutErr.code).toBe('TIMEOUT');

    const msg = getErrorMessage(timeoutErr, (key) => `translated:${key}`);
    expect(msg).toBe('translated:errors.TIMEOUT');
  });

  it('refreshes access token once on 401 and retries original request', async () => {
    setAuthSession({
      accessToken: 'expired-token',
      refreshToken: 'valid-refresh',
      role: 'donor',
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: false,
          error: { code: 'UNAUTHENTICATED', message: 'Expired' },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: { accessToken: 'fresh-token' },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: { id: 'u_1', role: 'donor' },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const me = await api.get('/auth/me');
    expect(me).toEqual({ id: 'u_1', role: 'donor' });
    expect(getAccessToken()).toBe('fresh-token');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/auth/refresh');
  });

  it('clears session and notifies expiry when refresh fails on 401', async () => {
    setAuthSession({
      accessToken: 'expired-token',
      refreshToken: 'bad-refresh',
      role: 'coordinator',
    });

    const expiredListener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, expiredListener);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: false,
          error: { code: 'UNAUTHENTICATED', message: 'Expired' },
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: false,
          error: { code: 'UNAUTHENTICATED', message: 'Bad refresh' },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.get('/auth/me')).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(getAuthSession()).toBeNull();
    expect(expiredListener).toHaveBeenCalledTimes(1);

    window.removeEventListener(SESSION_EXPIRED_EVENT, expiredListener);
  });
});
