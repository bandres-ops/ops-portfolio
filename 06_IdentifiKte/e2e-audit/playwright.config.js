const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    trace: 'on-first-retry',
    screenshot: 'on',
    video: 'on'
  },
  projects: [
    {
      name: 'admin',
      use: { 
        ...devices['Desktop Chrome'],
        baseURL: 'http://localhost:5173'
      },
    },
    {
      name: 'staff',
      use: {
        ...devices['Pixel 5'],
        baseURL: 'http://localhost:5174'
      }
    },
    {
      name: 'attendee',
      use: {
        ...devices['Pixel 5'],
        baseURL: 'http://localhost:5175'
      }
    }
  ],
});
