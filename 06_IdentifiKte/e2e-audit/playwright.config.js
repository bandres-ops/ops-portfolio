const { defineConfig, devices } = require('@playwright/test');
const desktop = { ...devices['Desktop Chrome'], channel: process.env.E2E_BROWSER_CHANNEL || undefined };

module.exports = defineConfig({
  testDir: './tests',
  testMatch: ['**/critical-flows.spec.js', '**/auth.spec.js', '**/admin-dashboard.spec.js', '**/commission-payments.spec.js'],
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? [['line'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_ADMIN_URL || 'http://127.0.0.1:5175',
    // Traces can capture auth headers and session tokens; screenshots and video
    // still provide useful diagnostics without recording those request values.
    trace: 'off',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure'
  },
  // Each fixture closes its database pool; separate projects prevent worker
  // reuse across suites and keep their disposable database lifecycle isolated.
  projects: [
    { name: 'auth', testMatch: '**/auth.spec.js', use: desktop },
    { name: 'dashboard', testMatch: '**/admin-dashboard.spec.js', use: desktop },
    { name: 'critical', testMatch: '**/critical-flows.spec.js', use: desktop },
    { name: 'commissions', testMatch: '**/commission-payments.spec.js', use: desktop },
  ],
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
