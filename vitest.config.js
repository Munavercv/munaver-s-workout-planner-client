import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
    env: {
      NODE_ENV: 'test',
      // Placeholders so server/config/env.js validates; tests connect to TEST_MONGODB_URI.
      MONGODB_URI: 'mongodb://placeholder/test',
      JWT_SECRET: 'test-secret-at-least-16-chars',
      // Must be a disposable database (its name has to contain "test").
      TEST_MONGODB_URI: process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/planner_test',
    },
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
});
