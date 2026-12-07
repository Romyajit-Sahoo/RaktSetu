const request = require('supertest');
const app = require('../../app');
const { connectDB } = require('../config/db');

describe('Phase 1 Backend Foundation', () => {
  test('GET /api/v1/health returns ok status, db state, and aiMockMode', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: {
        status: 'ok',
        db: 'disconnected',
        aiMockMode: true,
        mockMode: true,
        mockScenario: 'no_stock',
      },
    });
  });

  test('Unknown route returns standard 404 NOT_FOUND error envelope', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /api/v1/does-not-exist not found',
        details: [],
      },
    });
  });

  test('Invalid JSON payload returns standard 400 VALIDATION_ERROR envelope', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid JSON payload',
        details: [],
      },
    });
  });

  test('Helmet security headers and rate limit headers are present', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['ratelimit-limit']).toBe('100');
    expect(res.headers['ratelimit-remaining']).toBeDefined();
  });

  test('CORS allows configured CLIENT_URL and blocks disallowed origins', async () => {
    const allowedRes = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:5173');

    expect(allowedRes.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    const blockedRes = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://evil.example.com');

    expect(blockedRes.status).toBe(403);
    expect(blockedRes.headers['access-control-allow-origin']).toBeUndefined();
    expect(blockedRes.body).toEqual({
      success: false,
      error: {
        code: 'FORBIDDEN',
        message: 'Origin not allowed by CORS',
        details: [],
      },
    });
  });

  test('connectDB handles missing MONGODB_URI gracefully without crashing', async () => {
    const result = await connectDB('');
    expect(result).toEqual({ connected: false, reason: 'missing_uri' });
  });
});
