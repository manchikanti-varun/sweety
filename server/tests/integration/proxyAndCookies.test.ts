import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../helpers/testApp.js';

const attemptLogin = (app: Parameters<typeof request>[0], forwardedFor?: string) => {
  const req = request(app).post('/api/auth/login');
  if (forwardedFor) req.set('X-Forwarded-For', forwardedFor);
  return req.send({ email: 'nobody@example.com', password: 'wrong password' });
};

describe('without a trusted proxy (default)', () => {
  let testApp: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => {
    testApp = await createTestApp({ AUTH_RATE_LIMIT_MAX: '2' });
  });
  afterAll(async () => {
    await testApp.close();
  });

  it('ignores X-Forwarded-For, so a client cannot dodge the login limit by faking it', async () => {
    expect((await attemptLogin(testApp.app, '203.0.113.1')).status).toBe(401);
    expect((await attemptLogin(testApp.app, '203.0.113.2')).status).toBe(401);
    expect((await attemptLogin(testApp.app, '203.0.113.3')).status).toBe(429);
  });

  it('marks every API response as private and uncacheable', async () => {
    for (const path of ['/api/health', '/api/auth/me', '/api/readings', '/api/reports/daily']) {
      const res = await request(testApp.app).get(path);
      expect(res.headers['cache-control'], path).toBe('no-store');
    }
  });
});

describe('behind one trusted proxy (TRUST_PROXY=1, as in Docker)', () => {
  let testApp: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => {
    testApp = await createTestApp({
      AUTH_RATE_LIMIT_MAX: '2',
      TRUST_PROXY: '1',
      COOKIE_SECURE: 'true',
    });
  });
  afterAll(async () => {
    await testApp.close();
  });

  it('limits each real client separately instead of everyone sharing the proxy address', async () => {
    expect((await attemptLogin(testApp.app, '198.51.100.7')).status).toBe(401);
    expect((await attemptLogin(testApp.app, '198.51.100.7')).status).toBe(401);
    expect((await attemptLogin(testApp.app, '198.51.100.7')).status).toBe(429);
    // A different user behind the same proxy is unaffected.
    expect((await attemptLogin(testApp.app, '198.51.100.8')).status).toBe(401);
  });

  it('uses only the address the proxy saw, not values a client prepended', async () => {
    // Nginx appends the real address; anything earlier in the header came from the client.
    expect((await attemptLogin(testApp.app, '10.0.0.1, 198.51.100.7')).status).toBe(429);
  });

  it('sends the session cookie with Secure when COOKIE_SECURE=true', async () => {
    const res = await request(testApp.app)
      .post('/api/auth/register')
      .set('X-Forwarded-For', '198.51.100.20')
      .send({
        name: 'Secure Cookie',
        email: 'secure@example.com',
        password: 'long enough password',
      });
    expect(res.status).toBe(201);
    const cookie = (res.headers['set-cookie'] as unknown as string[])[0]!;
    expect(cookie).toMatch(/; Secure/);
    expect(cookie).toMatch(/HttpOnly/);
  });
});
