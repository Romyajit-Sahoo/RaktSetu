import api, { checkHealth } from '../services/api';
import { AppError, getErrorMessage, normalizeApiError } from '../utils/errorHandler';
import { clearAuthSession, setAuthSession } from '../utils/authStorage';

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
});
