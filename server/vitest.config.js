import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    setupFiles: ['tests/setup.js'],
    // Starting an in-memory MongoDB can take a few seconds the first time.
    hookTimeout: 60_000,
    // Values read by src/config/env.js when the tests import the app.
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test-secret-that-is-long-enough',
      BCRYPT_ROUNDS: '4',
      SCHEDULER_ENABLED: 'false',
      ALLOW_PRIVATE_TARGETS: 'true',
    },
  },
});
