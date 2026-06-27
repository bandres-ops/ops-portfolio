const { test, expect } = require('@playwright/test');

test.describe('Autenticación y RBAC', () => {

  test('Superadmin Login y Logout', async ({ page }) => {
    // Navigate to Admin UI (Assuming admin runs on 5173 and has a /login route)
    await page.goto('/login');

    // Fill the login form
    await page.fill('#email', 'guzman.brian@proton.me');
    await page.fill('#password', 'Arepill0#');
    
    // Submit
    await page.click('button[type="submit"]');

    // Wait for navigation to dashboard
    await page.waitForURL('/dashboard');
    
    // Verify dashboard renders
    await expect(page.locator('h1')).toContainText('Dashboard');

    // Test Logout (assuming a logout button exists)
    await page.click('text="Cerrar sesion"');
    await page.waitForURL('/login');
    await expect(page.locator('button[type="submit"]')).toBeVisible();
  });

  test('Error de Autenticación con clave incorrecta', async ({ page }) => {
    await page.goto('/login');
    await page.fill('#email', 'guzman.brian@proton.me');
    await page.fill('#password', 'wrongpassword');
    await page.click('button[type="submit"]');
    
    // Should show error banner
    await expect(page.locator('.login-error')).toBeVisible();
    await expect(page.url()).toContain('/login');
  });

});
