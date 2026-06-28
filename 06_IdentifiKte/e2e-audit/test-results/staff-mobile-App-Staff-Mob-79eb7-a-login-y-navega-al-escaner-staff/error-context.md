# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-mobile.spec.js >> App Staff Mobile >> Renderiza login y navega al escaner
- Location: tests\staff-mobile.spec.js:7:3

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/login
Call log:
  - navigating to "http://localhost:5173/login", waiting until "load"

```

# Test source

```ts
  1  | const { test, expect } = require('@playwright/test');
  2  | 
  3  | test.use({ baseURL: 'http://localhost:5173' });
  4  | 
  5  | test.describe('App Staff Mobile', () => {
  6  |   
  7  |   test('Renderiza login y navega al escaner', async ({ page }) => {
  8  |     // 1. Ir a login de staff
> 9  |     await page.goto('/login');
     |                ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/login
  10 |     
  11 |     // Verificar que estemos en el login de Staff (debe decir "IdentifiKte Staff" o similar)
  12 |     await expect(page.locator('h1')).toContainText('Acceso operativo');
  13 | 
  14 |     // 2. Login
  15 |     // Since we don't have a known staff user right now (it's created on the fly in the other scripts),
  16 |     // we will just try to login with a bad password and verify the error works, 
  17 |     // proving the app is functional up to the login point.
  18 |     await page.fill('#email', 'staff_falso@example.com');
  19 |     await page.fill('#password', '123456');
  20 |     await page.click('button[type="submit"]');
  21 | 
  22 |     // Verify error toast or message
  23 |     await expect(page.locator('.login-error, .toast')).toBeVisible();
  24 |   });
  25 | });
  26 | 
```