const { test, expect, request } = require('@playwright/test');
const { bootstrap, cleanup,addCardAuditFixture } = require('../support/e2eData');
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
    await acceptTestTerms(page, { dismissWelcome: true });
    await expect(page.getByRole('table').getByText(fixture.eventName, { exact: true })).toBeVisible();
    await page.goto(`/event/${event.id}`);
    await expect(page.getByRole('heading', { name: 'Inscripciones', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Exportar participantes', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Revisión del evento', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Revisión del evento', exact: true })).toBeVisible();
    for (const title of ['Pagos', 'Correos', 'Datos de participantes', 'Carnets', 'Preparación del equipo']) {
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    }
    await expect(page.getByText('Padrón offline, cámara y batería', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Actualizar revisión' }).click();
    await expect(page.getByRole('heading', { name: 'Preparación del equipo', exact: true })).toBeVisible();
    await page.goto('/operations/pending');
    await expect(page.getByRole('heading', { name: 'Operaciones pendientes', exact: true })).toBeVisible();
    await expect(page.getByLabel('Tipo', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Actualizar bandeja' })).toBeVisible();
    await page.goto('/identity-review');
    await expect(page.getByRole('heading', { name: 'Revisión de identidad', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Actualizar revisión' })).toBeVisible();
    await expect(page.getByLabel('Casos', { exact: true })).toBeVisible();
    await page.goto('/card-print-history');
    await expect(page.getByRole('heading', { name: 'Historial de lotes de carnets', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Actualizar historial' })).toBeVisible();
    const auditProfile=await addCardAuditFixture(fixture);
    await page.goto('/participants?profileId='+auditProfile);
    await page.getByText('Editar datos del carnet',{exact:true}).click();
    await page.getByLabel('Documento / DNI',{exact:true}).fill('E2E_NEW_DOC');
    const saved=page.waitForResponse(response=>response.url().endsWith('/card-data')&&response.request().method()==='PATCH');
    const refreshedAuditProfile=page.waitForResponse(response=>response.url().endsWith('/participants/'+auditProfile)&&response.request().method()==='GET');
    await page.getByRole('button',{name:'Guardar datos del carnet',exact:true}).click();
    expect((await saved).status()).toBe(200);
    expect((await refreshedAuditProfile).status()).toBe(200);
    await expect(page.getByText('Editar datos del carnet',{exact:true}).locator('..')).toHaveJSProperty('open',false);
    await page.getByText('Historial de correcciones del carnet',{exact:true}).click();
    await page.getByRole('button',{name:'Ver detalle protegido',exact:true}).click();
    const auditDialog=page.getByRole('dialog',{name:'Detalle protegido de la corrección'});
    await expect(auditDialog.getByText('E2E_OLD_DOC',{exact:true})).toHaveCount(0);
    await auditDialog.getByRole('button',{name:'Consultar valores anteriores y nuevos'}).click();
    await expect(auditDialog.getByText('E2E_OLD_DOC',{exact:true})).toBeVisible();
    await expect(auditDialog.getByText('E2E_NEW_DOC',{exact:true})).toBeVisible();
    await auditDialog.getByRole('button',{name:'Cerrar',exact:true}).click();
    await expect(page.getByText('E2E_OLD_DOC',{exact:true})).toHaveCount(0);
  });
});
