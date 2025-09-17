import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    testTimeout: 30000, // 30 seconds for API tests
    hookTimeout: 10000, // 10 seconds for setup/teardown
    reporters: ['default', 'junit'],
    outputFile: {
      junit: './test-results.xml'
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      exclude: [
        'node_modules/**',
        'dist/**',
        '*.config.ts',
        'test-utils/**'
      ]
    },
    pool: 'forks',
    poolOptions: {
      forks: {
        singleFork: true // Avoid port conflicts
      }
    },
    setupFiles: ['./test-setup.ts']
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, '../../'),
      '@test-utils': resolve(__dirname, './test-utils'),
      '~encore/clients': resolve(__dirname, './mocks/encore-clients'),
      '~encore/auth': resolve(__dirname, './mocks/encore-auth')
    }
  }
});