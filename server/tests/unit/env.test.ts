import { describe, expect, it } from 'vitest';
import { expiresInToSeconds, parseEnv } from '../../src/config/env.js';

const valid = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  CLIENT_URL: 'http://localhost:5173',
  JWT_SECRET: 'x'.repeat(32),
};

describe('parseEnv', () => {
  it('applies defaults for optional variables', () => {
    const env = parseEnv(valid);
    expect(env.PORT).toBe(5001);
    expect(env.NODE_ENV).toBe('development');
    expect(env.DATABASE_SSL).toBe(false);
    expect(env.BCRYPT_SALT_ROUNDS).toBe(12);
    expect(env.APP_TIMEZONE).toBe('Asia/Kolkata');
  });

  it('coerces numeric and boolean values', () => {
    const env = parseEnv({ ...valid, PORT: '8080', DATABASE_SSL: 'true' });
    expect(env.PORT).toBe(8080);
    expect(env.DATABASE_SSL).toBe(true);
  });

  it('rejects missing required variables', () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
  });

  it('rejects a short JWT secret without echoing its value', () => {
    expect(() => parseEnv({ ...valid, JWT_SECRET: 'short-secret' })).toThrow(/JWT_SECRET/);
    try {
      parseEnv({ ...valid, JWT_SECRET: 'short-secret' });
    } catch (error) {
      expect(String(error)).not.toContain('short-secret');
    }
  });

  it('rejects a non-postgres DATABASE_URL', () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: 'mysql://localhost/db' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('rejects an invalid timezone', () => {
    expect(() => parseEnv({ ...valid, APP_TIMEZONE: 'Mars/Base' })).toThrow(/APP_TIMEZONE/);
  });

  it('rejects the placeholder JWT secret in production only', () => {
    const placeholder = 'replace_with_secure_random_secret';
    expect(() => parseEnv({ ...valid, NODE_ENV: 'production', JWT_SECRET: placeholder })).toThrow(
      /placeholder/,
    );
    expect(parseEnv({ ...valid, JWT_SECRET: placeholder }).JWT_SECRET).toBe(placeholder);
  });

  it('defaults to a one day token and 12 bcrypt rounds', () => {
    const env = parseEnv(valid);
    expect(env.JWT_EXPIRES_IN).toBe('1d');
    expect(expiresInToSeconds(env.JWT_EXPIRES_IN)).toBe(86_400);
    expect(env.BCRYPT_SALT_ROUNDS).toBe(12);
  });

  it('validates the JWT lifetime format and converts it to seconds', () => {
    expect(expiresInToSeconds(parseEnv({ ...valid, JWT_EXPIRES_IN: '30m' }).JWT_EXPIRES_IN)).toBe(
      1800,
    );
    expect(expiresInToSeconds('12h')).toBe(43_200);
    for (const bad of ['', '1', 'd', '0d', '-1d', '1.5h', '1 day', '1w']) {
      expect(() => parseEnv({ ...valid, JWT_EXPIRES_IN: bad }), bad).toThrow(/JWT_EXPIRES_IN/);
    }
  });

  it('defaults cookies to SameSite=Lax and allows None only in production', () => {
    expect(parseEnv(valid).COOKIE_SAME_SITE).toBe('lax');
    expect(() => parseEnv({ ...valid, COOKIE_SAME_SITE: 'none' })).toThrow(/COOKIE_SAME_SITE/);
    expect(() => parseEnv({ ...valid, COOKIE_SAME_SITE: 'bogus' })).toThrow(/COOKIE_SAME_SITE/);
    const production = parseEnv({
      ...valid,
      NODE_ENV: 'production',
      COOKIE_SAME_SITE: 'none',
      JWT_SECRET: 'p'.repeat(40),
    });
    expect(production.COOKIE_SAME_SITE).toBe('none');
  });

  it('makes cookies secure in production by default, with an explicit override', () => {
    const production = { ...valid, NODE_ENV: 'production', JWT_SECRET: 'p'.repeat(40) };
    expect(parseEnv(valid).COOKIE_SECURE).toBe(false);
    expect(parseEnv(production).COOKIE_SECURE).toBe(true);
    expect(parseEnv({ ...production, COOKIE_SECURE: 'false' }).COOKIE_SECURE).toBe(false);
    expect(
      parseEnv({ ...valid, COOKIE_SECURE: 'true', COOKIE_SAME_SITE: 'none' }).COOKIE_SAME_SITE,
    ).toBe('none');
    expect(() =>
      parseEnv({ ...production, COOKIE_SECURE: 'false', COOKIE_SAME_SITE: 'none' }),
    ).toThrow(/COOKIE_SAME_SITE/);
    expect(() => parseEnv({ ...valid, COOKIE_SECURE: 'yes' })).toThrow(/COOKIE_SECURE/);
  });

  it('trusts no proxy by default and accepts a small hop count', () => {
    expect(parseEnv(valid).TRUST_PROXY).toBe(0);
    expect(parseEnv({ ...valid, TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
    for (const bad of ['-1', '1.5', 'true', '9']) {
      expect(() => parseEnv({ ...valid, TRUST_PROXY: bad }), bad).toThrow(/TRUST_PROXY/);
    }
  });
});
