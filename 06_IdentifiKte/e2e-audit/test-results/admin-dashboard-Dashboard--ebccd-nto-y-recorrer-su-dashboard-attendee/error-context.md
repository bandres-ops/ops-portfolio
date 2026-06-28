# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: admin-dashboard.spec.js >> Dashboard Admin y Botones >> Crear un nuevo evento y recorrer su dashboard
- Location: tests\admin-dashboard.spec.js:14:3

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5175/login
Call log:
  - navigating to "http://localhost:5175/login", waiting until "load"

```

# Test source

```ts
  1  | const { test, expect } = require('@playwright/test');
  2  | 
  3  | test.describe('Dashboard Admin y Botones', () => {
  4  |   
  5  |   test.beforeEach(async ({ page }) => {
  6  |     // Login
> 7  |     await page.goto('/login');
     |                ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5175/login
  8  |     await page.fill('#email', 'guzman.brian@proton.me');
  9  |     await page.fill('#password', 'Arepill0#');
  10 |     await page.click('button[type="submit"]');
  11 |     await page.waitForURL('/dashboard');
  12 |   });
  13 | 
  14 |   test('Crear un nuevo evento y recorrer su dashboard', async ({ page }) => {
  15 |     // Click on "Nuevo evento"
  16 |     await page.click('#btn-create-event');
  17 | 
  18 |     // Fill form (Assuming it opens a modal)
  19 |     await expect(page.locator('h2:has-text("Crear Evento")')).toBeVisible();
  20 |     await page.fill('input[id="event-name"]', 'Evento E2E Playwright');
  21 |     await page.fill('input[id="event-start"]', '2026-10-10T10:00');
  22 |     await page.fill('input[id="event-end"]', '2026-10-11T10:00');
  23 |     await page.fill('input[id="event-location"]', 'Obelisco');
  24 |     await page.fill('input[id="event-capacity"]', '100');
  25 |     await page.fill('input[id="event-price"]', '2000');
  26 |     
  27 |     // Select admin
  28 |     await page.fill('input[id="admin-search"]', 'auditadmin');
  29 |     await page.click('.admin-option:has-text("auditadmin")');
  30 | 
  31 |     // Save
  32 |     await page.click('button[type="submit"]');
  33 | 
  34 |     // Wait for the modal to close and the new event to appear
  35 |     await expect(page.locator('h2:has-text("Crear Evento")')).toBeHidden();
  36 |     
  37 |     // Find the new event in the list
  38 |     const newEventCard = page.locator('.event-card', { hasText: 'Evento E2E Playwright' }).first();
  39 |     await expect(newEventCard).toBeVisible();
  40 | 
  41 |     // Go to dashboard
  42 |     await newEventCard.locator('.event-manage-btn').first().click();
  43 |     await expect(page).toHaveURL(/\/events\/[^\/]+\/dashboard/);
  44 | 
  45 |     // Test buttons in dashboard
  46 |     await expect(page.locator('#btn-export-registrations-csv')).toBeVisible();
  47 |     await page.click('#filter-paid');
  48 |   });
  49 | });
  50 | 
```