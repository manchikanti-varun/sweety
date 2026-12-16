import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../helpers/testApp.js';

type TestApp = Awaited<ReturnType<typeof createTestApp>>;

let testApp: TestApp;
const JWT_SECRET = 'test_only_secret_that_is_at_least_32_chars';
const COOKIE_NAME = 'sweety_token';
const PASSWORD = 'correct horse battery';

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

const api = () => request(testApp.app);

function validUser(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Asha Rao',
    email: `user${Math.random().toString(36).slice(2)}@example.com`,
    password: PASSWORD,
    ...overrides,
  };
}

/** The token value from a response's Set-Cookie header, or undefined. */
function tokenFrom(res: request.Response): string | undefined {
  const header = (res.headers['set-cookie'] as unknown as string[] | undefined)?.find((c) =>
    c.startsWith(`${COOKIE_NAME}=`),
  );
  return header?.split(';')[0]?.slice(COOKIE_NAME.length + 1) || undefined;
}

const withToken = (token: string) => `${COOKIE_NAME}=${token}`;

async function register(overrides: Record<string, unknown> = {}) {
  const body = validUser(overrides);
  const res = await api().post('/api/auth/register').send(body);
  return { body, res, token: tokenFrom(res) };
}

describe('POST /api/auth/register', () => {
  it('creates the account, signs the user in and returns safe details', async () => {
    const { res } = await register({
      name: '  Asha Rao  ',
      email: '  Asha.Rao@Example.COM ',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      name: 'Asha Rao',
      email: 'asha.rao@example.com',
      createdAt: expect.any(String),
    });
    expect(Object.keys(res.body.data)).toEqual(['user']);

    const cookie = (res.headers['set-cookie'] as unknown as string[])[0]!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//);

    // Already authenticated: the new cookie works immediately.
    const profile = await api()
      .get('/api/auth/me')
      .set('Cookie', withToken(tokenFrom(res)!));
    expect(profile.status).toBe(200);
    expect(profile.body.data.user.email).toBe('asha.rao@example.com');
  });

  it('stores a bcrypt hash with cost 10 (test setting), never the password', async () => {
    const { body } = await register();
    const { rows } = await testApp.db.pool.query(
      'SELECT password_hash FROM users WHERE email = $1',
      [body.email],
    );
    const hash: string = rows[0].password_hash;

    expect(hash).not.toContain(PASSWORD);
    expect(hash).toMatch(/^\$2[aby]\$10\$/);
    expect(await bcrypt.compare(PASSWORD, hash)).toBe(true);
    expect(await bcrypt.compare('wrong password', hash)).toBe(false);
  });

  it('issues a JWT for the new user that expires in one day', async () => {
    const { res, token } = await register();
    const payload = jwt.verify(token!, JWT_SECRET, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    expect(payload.sub).toBe(res.body.data.user.id);
    expect(payload.exp! - payload.iat!).toBe(86_400);
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'sub']);
  });

  it('rejects a duplicate email with 409, including different letter case', async () => {
    const { body } = await register({ email: 'dup@example.com' });
    const same = await api().post('/api/auth/register').send(body);
    const upper = await api()
      .post('/api/auth/register')
      .send({ ...body, email: ' DUP@Example.com ' });

    for (const res of [same, upper]) {
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(res.headers['set-cookie']).toBeUndefined();
    }
  });

  it('lets exactly one of many simultaneous registrations for one email succeed', async () => {
    const body = validUser({ email: 'race@example.com' });
    const results = await Promise.all(
      Array.from({ length: 6 }, () => api().post('/api/auth/register').send(body)),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(5);

    const { rows } = await testApp.db.pool.query(
      'SELECT count(*)::int AS n FROM users WHERE email = $1',
      [body.email],
    );
    expect(rows[0].n).toBe(1);
  });

  it.each([
    ['missing body', undefined],
    ['missing name', { name: undefined }],
    ['blank name', { name: '   ' }],
    ['name over 100 characters', { name: 'x'.repeat(101) }],
    ['missing email', { email: undefined }],
    ['malformed email', { email: 'not-an-email' }],
    ['email without domain', { email: 'user@' }],
    ['missing password', { password: undefined }],
    ['7 character password', { password: '1234567' }],
    ['73 byte password', { password: 'a'.repeat(73) }],
    ['multi-byte password over 72 bytes', { password: '€'.repeat(25) }],
    ['non-string password', { password: 12345678 }],
  ])('rejects invalid input: %s', async (_label, overrides) => {
    const email = `invalid${Math.random().toString(36).slice(2)}@example.com`;
    const payload = overrides === undefined ? undefined : validUser({ email, ...overrides });
    const res = await api().post('/api/auth/register').send(payload);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.headers['set-cookie']).toBeUndefined();
    const { rows } = await testApp.db.pool.query('SELECT 1 FROM users WHERE email = $1', [email]);
    expect(rows).toHaveLength(0);
  });

  it('accepts a password of exactly 72 bytes', async () => {
    const { res } = await register({ password: 'a'.repeat(72) });
    expect(res.status).toBe(201);
  });

  it('never puts the password, hash or token in a response body', async () => {
    const { res } = await register();
    const text = JSON.stringify(res.body);
    const { rows } = await testApp.db.pool.query('SELECT password_hash FROM users WHERE id = $1', [
      res.body.data.user.id,
    ]);
    for (const secret of [PASSWORD, rows[0].password_hash, tokenFrom(res)!, 'password']) {
      expect(text).not.toContain(secret);
    }
  });
});

describe('POST /api/auth/login', () => {
  it('signs a registered user in with a case-insensitive email', async () => {
    const { res: registered } = await register({ email: 'login@example.com' });
    const res = await api()
      .post('/api/auth/login')
      .send({ email: '  LOGIN@example.com ', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.data.user).toEqual(registered.body.data.user);
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash|token/i);

    const cookie = (res.headers['set-cookie'] as unknown as string[])[0]!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Max-Age=86400/);
  });

  it('answers a wrong password and an unknown email identically', async () => {
    const { body } = await register();
    const wrongPassword = await api()
      .post('/api/auth/login')
      .send({ email: body.email, password: 'not the password' });
    const unknownEmail = await api()
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: PASSWORD });

    for (const res of [wrongPassword, unknownEmail]) {
      expect(res.status).toBe(401);
      expect(res.body.error).toEqual({
        code: 'UNAUTHORIZED',
        message: 'Invalid email or password',
      });
      expect(res.headers['set-cookie']).toBeUndefined();
    }
  });

  it.each([
    ['empty body', {}],
    ['malformed email', { email: 'nope', password: PASSWORD }],
    ['empty password', { email: 'a@example.com', password: '' }],
  ])('rejects invalid input: %s', async (_label, payload) => {
    const res = await api().post('/api/auth/login').send(payload);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/auth/me', () => {
  it('returns the id, name, email and creation time of the signed-in user only', async () => {
    const { res, token } = await register({ name: 'Me Myself' });
    const profile = await api().get('/api/auth/me').set('Cookie', withToken(token!));

    expect(profile.status).toBe(200);
    expect(profile.body).toEqual({ success: true, data: { user: res.body.data.user } });
    expect(Object.keys(profile.body.data.user).sort()).toEqual([
      'createdAt',
      'email',
      'id',
      'name',
    ]);
  });

  const expectUnauthorized = (res: request.Response) => {
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  };

  it('rejects a request without a cookie', async () => {
    expectUnauthorized(await api().get('/api/auth/me'));
  });

  it('rejects a malformed token', async () => {
    expectUnauthorized(await api().get('/api/auth/me').set('Cookie', withToken('garbage')));
  });

  it('rejects a token signed with a different secret', async () => {
    const { res } = await register();
    const forged = jwt.sign({}, 'another_secret_that_is_at_least_32_chars', {
      subject: res.body.data.user.id,
      expiresIn: 60,
    });
    expectUnauthorized(await api().get('/api/auth/me').set('Cookie', withToken(forged)));
  });

  it('rejects an expired token', async () => {
    const { res } = await register();
    const expired = jwt.sign({}, JWT_SECRET, { subject: res.body.data.user.id, expiresIn: -10 });
    expectUnauthorized(await api().get('/api/auth/me').set('Cookie', withToken(expired)));
  });

  it('rejects an unsigned token (alg none)', async () => {
    const { res } = await register();
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const unsigned = `${encode({ alg: 'none', typ: 'JWT' })}.${encode({
      sub: res.body.data.user.id,
      exp: Math.floor(Date.now() / 1000) + 600,
    })}.`;
    expectUnauthorized(await api().get('/api/auth/me').set('Cookie', withToken(unsigned)));
  });

  it('rejects a valid token whose subject is not a user id', async () => {
    const notAnId = jwt.sign({}, JWT_SECRET, { subject: "1' OR '1'='1", expiresIn: 60 });
    expectUnauthorized(await api().get('/api/auth/me').set('Cookie', withToken(notAnId)));
  });

  it('rejects a valid token for an account that no longer exists', async () => {
    const { res, token } = await register();
    await testApp.db.pool.query('DELETE FROM users WHERE id = $1', [res.body.data.user.id]);
    expectUnauthorized(await api().get('/api/auth/me').set('Cookie', withToken(token!)));
  });

  it('ignores a user id supplied by the client', async () => {
    const alice = await register({ name: 'Alice' });
    const bob = await register({ name: 'Bob' });
    const res = await api()
      .get(`/api/auth/me?userId=${bob.res.body.data.user.id}`)
      .set('Cookie', withToken(alice.token!))
      .set('X-User-Id', bob.res.body.data.user.id);
    expect(res.body.data.user.name).toBe('Alice');
  });
});

describe('POST /api/auth/logout', () => {
  it('clears the cookie and ends the browser session', async () => {
    const agent = request.agent(testApp.app);
    const body = validUser();
    await agent.post('/api/auth/register').send(body).expect(201);
    await agent.get('/api/auth/me').expect(200);

    const res = await agent.post('/api/auth/logout');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const cleared = (res.headers['set-cookie'] as unknown as string[])[0]!;
    expect(cleared).toMatch(new RegExp(`^${COOKIE_NAME}=;`));
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(cleared).toMatch(/HttpOnly/i);

    await agent.get('/api/auth/me').expect(401);
  });

  it('can be repeated, and works without a session', async () => {
    const agent = request.agent(testApp.app);
    await agent.post('/api/auth/logout').expect(200);
    await agent.post('/api/auth/logout').expect(200);
  });

  it('allows signing in again afterwards', async () => {
    const agent = request.agent(testApp.app);
    const body = validUser();
    await agent.post('/api/auth/register').send(body).expect(201);
    await agent.post('/api/auth/logout').expect(200);
    await agent.post('/api/auth/login').send({ email: body.email, password: PASSWORD }).expect(200);
    await agent.get('/api/auth/me').expect(200);
  });
});

describe('independent sessions', () => {
  it('keeps two users separate and unaffected by each other’s logout', async () => {
    const alice = request.agent(testApp.app);
    const bob = request.agent(testApp.app);
    await alice
      .post('/api/auth/register')
      .send(validUser({ name: 'Alice' }))
      .expect(201);
    await bob
      .post('/api/auth/register')
      .send(validUser({ name: 'Bob' }))
      .expect(201);

    expect((await alice.get('/api/auth/me')).body.data.user.name).toBe('Alice');
    expect((await bob.get('/api/auth/me')).body.data.user.name).toBe('Bob');

    await alice.post('/api/auth/logout').expect(200);
    await alice.get('/api/auth/me').expect(401);
    expect((await bob.get('/api/auth/me')).body.data.user.name).toBe('Bob');
  });

  it('allows one user to be signed in from two browsers at once', async () => {
    const body = validUser();
    await api().post('/api/auth/register').send(body).expect(201);
    const first = request.agent(testApp.app);
    const second = request.agent(testApp.app);
    await first.post('/api/auth/login').send({ email: body.email, password: PASSWORD }).expect(200);
    await second
      .post('/api/auth/login')
      .send({ email: body.email, password: PASSWORD })
      .expect(200);

    await first.post('/api/auth/logout').expect(200);
    await second.get('/api/auth/me').expect(200);
  });
});

describe('request protection', () => {
  const trusted = 'http://localhost:5173';

  it('rejects state-changing requests from an untrusted browser origin', async () => {
    const res = await api()
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: 'a@example.com', password: PASSWORD });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('accepts the configured frontend origin and requests without an Origin header', async () => {
    const body = validUser();
    const fromFrontend = await api().post('/api/auth/register').set('Origin', trusted).send(body);
    expect(fromFrontend.status).toBe(201);
    expect(fromFrontend.headers['access-control-allow-origin']).toBe(trusted);
    expect(fromFrontend.headers['access-control-allow-credentials']).toBe('true');
    await api().post('/api/auth/login').send({ email: body.email, password: PASSWORD }).expect(200);
  });

  it('does not restrict the origin of read-only requests', async () => {
    const res = await api().get('/api/health').set('Origin', 'https://other.example');
    expect(res.status).toBe(200);
  });

  it('does not allow another site to read responses through CORS', async () => {
    const res = await api().get('/api/health').set('Origin', 'https://other.example');
    expect(res.headers['access-control-allow-origin']).toBe(trusted);
  });
});
