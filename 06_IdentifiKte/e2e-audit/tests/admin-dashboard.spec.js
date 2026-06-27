const { test, expect } = require('@playwright/test');

test.describe('Dashboard Admin y Botones', () => {
  
  test.beforeEach(async ({ page }) => {
    // Login
    await page.goto('/login');
    await page.fill('#email', 'guzman.brian@proton.me');
    await page.fill('#password', 'Arepill0#');
    await page.click('button[type="submit"]');
    await page.waitForURL('/dashboard');
  });

  test('Crear un nuevo evento y recorrer su dashboard', async ({ page }) => {
    // Click on "Nuevo evento"
    await page.click('#btn-create-event');

    // Fill form (Assuming it opens a modal)
    await expect(page.locator('h2:has-text("Crear Evento")')).toBeVisible();
    await page.fill('input[id="event-name"]', 'Evento E2E Playwright');
    await page.fill('input[id="event-start"]', '2026-10-10T10:00');
    await page.fill('input[id="event-end"]', '2026-10-11T10:00');
    await page.fill('input[id="event-location"]', 'Obelisco');
    await page.fill('input[id="event-capacity"]', '100');
    await page.fill('input[id="event-price"]', '2000');
    
    // Select admin
    await page.fill('input[id="admin-search"]', 'auditadmin');
    await page.click('.admin-option:has-text("auditadmin")');

    // Save
    await page.click('button[type="submit"]');

    // Wait for the modal to close and the new event to appear
    await expect(page.locator('h2:has-text("Crear Evento")')).toBeHidden();
    
    // Find the new event in the list
    const newEventCard = page.locator('.event-card', { hasText: 'Evento E2E Playwright' }).first();
    await expect(newEventCard).toBeVisible();

    // Go to dashboard
    await newEventCard.locator('.event-manage-btn').first().click();
    await expect(page).toHaveURL(/\/events\/[^\/]+\/dashboard/);

    // Test buttons in dashboard
    await expect(page.locator('#btn-export-registrations-csv')).toBeVisible();
    await page.click('#filter-paid');
  });
});
