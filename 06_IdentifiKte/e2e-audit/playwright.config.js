const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  testMatch: '**/critical-flows.spec.js',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['line'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_ADMIN_URL || 'http://127.0.0.1:5175',
    // Traces can capture auth headers and session tokens; screenshots and video
    // still provide useful diagnostics without recording those request values.
    trace: 'off',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure'
  },
  projects: [{ name: 'critical', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node support/mock-mercadopago.js',
      url: 'http://127.0.0.1:3999/health',
      reuseExistingServer: !process.env.CI,
      timeout: 30000,
    },
    {
      command: 'node support/start-test-api.js',
      url: `${process.env.E2E_API_URL || 'http://127.0.0.1:3000'}/health/live`,
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
    },
    {
      command: 'npm --prefix ../identifikte-admin run dev -- --host 127.0.0.1',
      url: process.env.E2E_ADMIN_URL || 'http://127.0.0.1:5175',
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
      env: {
        VITE_API_URL: process.env.E2E_API_URL || 'http://127.0.0.1:3000',
        VITE_SOCKET_URL: process.env.E2E_API_URL || 'http://127.0.0.1:3000',
      },
    },
  ],
});
