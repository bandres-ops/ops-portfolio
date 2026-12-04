const { defineConfig } = require('vitest/config');

module.exports = defineConfig({
  test: {
    setupFiles: ['./tests/setup.js'],
    clearMocks: true,
    restoreMocks: true,
    environment: 'node',
    coverage: {
      // Enabled on demand via `npm run test:coverage` (and --coverage).
      provider: 'v8',
      reporter: ['text-summary', 'json-summary'],
      // Regression floor for the unit suite. Measured unit coverage is
      // ~62% lines / 59% statements / 57% functions / 47% branches; these
      // thresholds sit below that with margin so the gate catches a real
      // drop without flaking across environments. Raise as coverage grows.
      thresholds: {
        lines: 55,
        statements: 50,
        functions: 50,
        branches: 42,
      },
    },
  },
});
