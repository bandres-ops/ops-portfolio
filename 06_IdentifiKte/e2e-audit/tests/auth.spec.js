const { test, expect } = require('@playwright/test');
const { bootstrap, cleanup } = require('../support/e2eData');
const { acceptTestTerms } = require('../support/uiFlows');

let fixture;
test.describe('Autenticación con cuentas desechables', () => {
  test.beforeAll(async () => { fixture = await bootstrap(); });
  test.afterAll(async () => { await cleanup(fixture); });

  test('protege el dashboard sin sesión', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('rechaza una contraseña incorrecta', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Correo electrónico').fill(fixture.admin.email);
    await page.getByLabel('Contraseña', { exact: true }).fill('synthetic-incorrect-password');
    await page.getByRole('button', { name: /iniciar sesión/i }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('inicia y cierra la sesión del organizador', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Correo electrónico').fill(fixture.admin.email);
    await page.getByLabel('Contraseña', { exact: true }).fill(fixture.password);
    await page.getByRole('button', { name: /iniciar sesión/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await acceptTestTerms(page, { dismissWelcome: true });
    const logoutResponse = page.waitForResponse(response => response.url().endsWith('/api/auth/logout')
      && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
    const revoked = await logoutResponse;
    expect(revoked.ok()).toBeTruthy();
    await revoked.finished();
    await expect(page).toHaveURL(/\/login$/);
    // The original page may still complete its final location.replace. A new
    // page shares the cookies and verifies durable logout without racing it.
    const protectedPage = await page.context().newPage();
    try {
      await protectedPage.goto('/dashboard');
      await expect(protectedPage).toHaveURL(/\/login$/);
    } finally { await protectedPage.close(); }
  });
});

