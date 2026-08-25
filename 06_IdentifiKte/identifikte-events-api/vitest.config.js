const { defineConfig } = require('vitest/config');

module.exports = defineConfig({
  test: {
    setupFiles: ['./tests/setup.js'],
    clearMocks: true,
    restoreMocks: true,
    environment: 'node',
  },
});
