import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../helpers/testApp.js';

let testApp: Awaited<ReturnType<typeof createTestApp>>;

beforeAll(async () => {
  testApp = await createTestApp({ AUTH_RATE_LIMIT_MAX: '3' });
});

afterAll(async () => {
  await testApp.close();
});

describe('auth rate limiting', () => {
  it('blocks the 4th login attempt in the window with a 429 in the standard error shape', async () => {
    const attempt = () =>
      request(testApp.app)
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'wrong password' });

    for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(401);

    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(blocked.headers['ratelimit']).toBeDefined();
  });

  it('shares the limit with registration and leaves other routes alone', async () => {
    const register = await request(testApp.app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'a@example.com', password: 'long enough password' });
    expect(register.status).toBe(429);

    expect((await request(testApp.app).get('/api/health')).status).toBe(200);
    expect((await request(testApp.app).post('/api/auth/logout')).status).toBe(200);
  });
});
