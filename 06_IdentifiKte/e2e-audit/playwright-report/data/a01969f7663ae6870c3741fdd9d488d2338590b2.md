# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.js >> Autenticación y RBAC >> Error de Autenticación con clave incorrecta
- Location: tests\auth.spec.js:28:3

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
  3  | test.describe('Autenticación y RBAC', () => {
  4  | 
  5  |   test('Superadmin Login y Logout', async ({ page }) => {
  6  |     // Navigate to Admin UI (Assuming admin runs on 5173 and has a /login route)
  7  |     await page.goto('/login');
  8  | 
  9  |     // Fill the login form
  10 |     await page.fill('#email', 'guzman.brian@proton.me');
  11 |     await page.fill('#password', 'Arepill0#');
  12 |     
  13 |     // Submit
  14 |     await page.click('button[type="submit"]');
  15 | 
  16 |     // Wait for navigation to dashboard
  17 |     await page.waitForURL('/dashboard');
  18 |     
  19 |     // Verify dashboard renders
  20 |     await expect(page.locator('h1')).toContainText('Dashboard');
  21 | 
  22 |     // Test Logout (assuming a logout button exists)
  23 |     await page.click('text="Cerrar sesion"');
  24 |     await page.waitForURL('/login');
  25 |     await expect(page.locator('button[type="submit"]')).toBeVisible();
  26 |   });
  27 | 
  28 |   test('Error de Autenticación con clave incorrecta', async ({ page }) => {
> 29 |     await page.goto('/login');
     |                ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5175/login
  30 |     await page.fill('#email', 'guzman.brian@proton.me');
  31 |     await page.fill('#password', 'wrongpassword');
  32 |     await page.click('button[type="submit"]');
  33 |     
  34 |     // Should show error banner
  35 |     await expect(page.locator('.login-error')).toBeVisible();
  36 |     await expect(page.url()).toContain('/login');
  37 |   });
  38 | 
  39 | });
  40 | 
```