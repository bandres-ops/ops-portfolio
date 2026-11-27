const { test, expect, request } = require('@playwright/test');
const { bootstrap, cleanup } = require('../support/e2eData');
const { acceptTestTerms } = require('../support/uiFlows');

let fixture;
let api;
test.describe('Dashboard del organizador con datos desechables', () => {
  test.beforeAll(async () => {
    fixture = await bootstrap();
    api = await request.newContext({ baseURL: fixture.apiBaseURL, extraHTTPHeaders: { Origin: fixture.adminBaseURL } });
  });
  test.afterAll(async () => { await api?.dispose(); await cleanup(fixture); });

  test('crea un evento y muestra su operación y exportación', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const login = await api.post('/api/auth/login', { data: { email: fixture.admin.email, password: fixture.password } });
    expect(login.ok()).toBeTruthy();
    const token = (await login.json()).data.accessToken;
    const created = await api.post('/api/superadmin/events', {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        name: fixture.eventName, description: 'Evento sintético de regresión',
        dates: { startDate: new Date(Date.now() + 86400000).toISOString(), endDate: new Date(Date.now() + 172800000).toISOString() },
        location: { city: 'Buenos Aires' }, settings: { capacity: 50, price: 0 },
        status: 'draft', registration_mode: 'custom',
      },
    });
    expect(created.status()).toBe(201);
    const event = (await created.json()).data.event;
    await page.goto('/login');
    await page.getByLabel('Correo electrónico').fill(fixture.admin.email);
    await page.getByLabel('Contraseña', { exact: true }).fill(fixture.password);
    await page.getByRole('button', { name: /iniciar sesión/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await acceptTestTerms(page);
    await expect(page.getByRole('table').getByText(fixture.eventName, { exact: true })).toBeVisible();
    await page.goto(`/event/${event.id}`);
    await expect(page.getByRole('heading', { name: 'Inscripciones', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Exportar participantes', exact: true })).toBeVisible();
  });
});
