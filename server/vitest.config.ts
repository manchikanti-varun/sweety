import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['tests/helpers/globalSetup.ts'],
    testTimeout: 20_000,
    hookTimeout: 60_000,
    include: ['tests/**/*.test.ts'],
    // Safe, non-secret values so modules that validate env can be imported in tests.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://test:test@localhost:5432/sweety_test',
      CLIENT_URL: 'http://localhost:5173',
      JWT_SECRET: 'test_only_secret_that_is_at_least_32_chars',
      LOG_LEVEL: 'silent',
      // Cheapest bcrypt cost the schema allows, to keep tests fast.
      BCRYPT_SALT_ROUNDS: '10',
      // Generous so ordinary tests never hit the limiter; its own test lowers it.
      AUTH_RATE_LIMIT_MAX: '1000',
    },
  },
});
