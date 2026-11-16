const { test, expect, request } = require('@playwright/test');
const crypto = require('node:crypto');
const { bootstrap, addStaffToEvent, cleanup } = require('../support/e2eData');

let fixture;
let api;
let organizerToken;
let staffToken;
let standardToken;
let event;
let registration;
let webhookSecret;

const auth = (token) => ({ Authorization: `Bearer ${token}` });

test.describe.serial('IdentifiKTe critical E2E flows', () => {
  test.beforeAll(async () => {
    fixture = await bootstrap();
    webhookSecret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
    api = await request.newContext({
      baseURL: fixture.apiBaseURL,
      extraHTTPHeaders: { Origin: fixture.adminBaseURL },
    });

    const login = async (email) => {
      const response = await api.post('/api/auth/login', { data: { email, password: fixture.password } });
      const body = await response.json();
      expect(response.ok(), `fixture login failed with HTTP ${response.status()} (${body.error?.code || 'unknown'})`).toBeTruthy();
      return body.data.accessToken;
    };

    organizerToken = await login(fixture.admin.email);
    staffToken = await login(fixture.staff.email);
    standardToken = await login(fixture.standardAdmin.email);
  });

  test.afterAll(async () => {
    await api?.dispose();
    await cleanup(fixture);
  });

  test('login de organizador, crea/configura y publica un evento', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Correo electrónico').fill(fixture.admin.email);
    await page.getByLabel('Contraseña', { exact: true }).fill(fixture.password);
    await page.getByRole('button', { name: /iniciar sesión/i }).click();
    await expect(page).not.toHaveURL(/\/login$/);

    const createResponse = await api.post('/api/superadmin/events', {
      headers: auth(organizerToken),
      data: {
        name: fixture.eventName,
        description: 'Evento E2E pago',
        dates: {
          startDate: new Date(Date.now() + 86400000).toISOString(),
          endDate: new Date(Date.now() + 172800000).toISOString(),
        },
        location: { city: 'Buenos Aires' },
        settings: { capacity: 50, price: 1500 },
        status: 'draft',
        registration_mode: 'custom',
      },
    });
    expect(createResponse.status()).toBe(201);
    event = (await createResponse.json()).data.event;
    fixture.publicSlug = event.slug;

    const formSchemaResponse = await api.put(`/api/events/${event.id}/form-schema`, {
      headers: auth(organizerToken),
      data: {
        registrationFormSchema: {
          version: 2,
          title: 'Inscripción E2E',
          submitLabel: 'Enviar inscripción',
          sections: [
            {
              id: 'participant',
              title: 'Datos del participante',
              fields: [
                { id: 'full_name', key: 'full_name', label: 'Nombre completo', type: 'text', required: true, order: 0 },
                { id: 'email', key: 'email', label: 'Email', type: 'text', required: true, order: 1 },
                { id: 'phone', key: 'phone', label: 'Teléfono', type: 'text', required: true, order: 2 },
              ],
              navigation: { rules: [], default: 'next' },
            },
            {
              id: 'ticket',
              title: 'Entrada',
              fields: [
                { id: 'ticket_type', key: 'ticket_type', label: 'Tipo de entrada', type: 'text', required: true, order: 0 },
              ],
              navigation: { rules: [], default: 'submit' },
            },
          ],
        },
      },
    });
    expect(formSchemaResponse.status()).toBe(200);

    const publishResponse = await api.patch(`/api/superadmin/events/${event.id}`, {
      headers: auth(organizerToken),
      data: { status: 'active' },
    });
    expect(publishResponse.status()).toBe(200);
    await addStaffToEvent({ eventId: event.id, userId: fixture.staff.id, organizationId: fixture.organizationA });
  });

  test('abre página pública y crea registration contra el checkout mock', async ({ page }) => {
    await page.route('http://localhost/mock-checkout', async (route) => {
      await route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Mock Mercado Pago</title><h1>Provider mock</h1>' });
    });
    await page.goto(`/public/event/${fixture.publicSlug}`);
    await expect(page.getByText(fixture.eventName)).toBeVisible();

    const attendeeEmail = `attendee-${Date.now()}@example.test`;
    await page.locator('#field-full_name').fill('E2E Attendee');
    await page.locator('#field-email').fill(attendeeEmail);
    await page.locator('#field-phone').fill('+54 11 5555 5555');

    const formSubmit = page.locator('form button[type="submit"]');
    await expect(formSubmit).toHaveAccessibleName(/siguiente/i);
    await formSubmit.click();
    await page.locator('#field-ticket_type').fill('General');
    await expect(formSubmit).toHaveAccessibleName(/enviar inscripción/i);

    const responsePromise = page.waitForResponse((response) =>
      response.url().includes(`/api/public/events/${fixture.publicSlug}/registrations`) && response.request().method() === 'POST'
    );
    await formSubmit.click();
    const response = await responsePromise;
    expect(response.status()).toBe(201);
    await expect(page).toHaveURL('http://localhost/mock-checkout');
    await expect(page).toHaveTitle(/Mock Mercado Pago/);

    const db = require('../../identifikte-events-api/tests/integration/testDatabase');
    const registrationResult = await db.query(
      'SELECT id, email, buyer_total, ticket_price FROM registrations WHERE event_id = $1 AND email = $2',
      [event.id, attendeeEmail]
    );
    expect(registrationResult.rowCount).toBe(1);
    registration = registrationResult.rows[0];
  });

  test('aprueba pago, entrega el kit con el QR del correo y registra ingreso con el carnet', async () => {
    const expectedAmount = Number(registration.buyer_total ?? registration.ticket_price);
    expect(expectedAmount).toBeGreaterThan(0);
    const paymentId = `e2e-payment-${registration.id}-${expectedAmount}`;
    const requestId = `e2e-request-${registration.id}`;
    const ts = Math.floor(Date.now() / 1000);
    const manifest = `id:${paymentId};request-id:${requestId};ts:${ts};`;
    const signature = crypto.createHmac('sha256', webhookSecret).update(manifest).digest('hex');
    const webhook = await api.post('/api/public/payments/mercadopago/webhook', {
      headers: { 'x-request-id': requestId, 'x-signature': `ts=${ts},v1=${signature}` },
      data: {
        type: 'payment',
        action: 'payment.updated',
        user_id: 'e2e-seller',
        data: { id: paymentId },
        external_reference: registration.id,
      },
    });
    const webhookBody = await webhook.json().catch(() => ({}));
    expect([200, 202], `webhook failed with HTTP ${webhook.status()}: ${JSON.stringify(webhookBody)}`).toContain(webhook.status());

    const statusResponse = await api.get(`/api/public/registrations/${registration.id}/status`, {
      params: { email: registration.email },
    });
    expect(statusResponse.ok()).toBeTruthy();
    expect((await statusResponse.json()).data.payment_status).toBe('paid');

    const db = require('../../identifikte-events-api/tests/integration/testDatabase');
    const qrResult = await db.query('SELECT qr_code,participant_profile_id,checked_in FROM registrations WHERE id = $1', [registration.id]);
    registration.qr_code = qrResult.rows[0].qr_code;
    expect(registration.qr_code).toMatch(/^idk:v1:/);

    const emailEntry = await api.post(`/api/events/${event.id}/scanner/scan`, {
      headers: auth(staffToken),
      data: { code: registration.qr_code },
    });
    expect((await emailEntry.json()).data.status).toBe('kit_only');
    const profileId = qrResult.rows[0].participant_profile_id;
    expect(profileId).toBeTruthy();
    const issued = await api.post(`/api/organization/participants/${profileId}/card/issue`, { headers: auth(organizerToken), data: {} });
    expect(issued.status()).toBe(201);
    const card = (await issued.json()).data;
    const lookup = await api.post(`/api/events/${event.id}/kits/lookup`, { headers: auth(staffToken), data: { code: registration.qr_code } });
    expect(lookup.status()).toBe(200);
    expect((await lookup.json()).data.cardNumber).toBe(card.card.card_number);
    const handover = { code: registration.qr_code, cardCode: card.qrPayload };
    const pickup = await api.post(`/api/events/${event.id}/kits/deliver`, { headers: auth(staffToken), data: handover });
    expect(pickup.status()).toBe(200);
    expect((await db.query('SELECT checked_in FROM registrations WHERE id=$1', [registration.id])).rows[0].checked_in).toBe(false);
    const duplicate = await api.post(`/api/events/${event.id}/kits/deliver`, { headers: auth(staffToken), data: handover });
    expect(duplicate.status()).toBe(409);
    const scan = await api.post(`/api/events/${event.id}/scanner/scan`, {
      headers: auth(staffToken), data: { code: card.qrPayload },
    });
    expect(scan.status()).toBe(200);
    expect((await scan.json()).data.status).toBe('valid');
  });

  test('permite registro manual autorizado y conserva su origen', async () => {
    const response = await api.post(`/api/events/${event.id}/registrations/manual`, {
      headers: auth(organizerToken),
      data: {
        fullName: 'E2E Invited Guest',
        email: `manual-${Date.now()}@example.test`,
        phone: '+54 11 5555 5556',
        ticketType: 'Invitación',
        classification: 'COMPLIMENTARY',
        reason: 'INVITACION',
        paymentMethod: 'invitation',
        amount: 0,
        additionalData: { document_number: `E2E-${Date.now()}` },
      },
    });
    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.data.registration.registration_source).toBe('complimentary');
    expect(body.data.registration.qr_code).toMatch(/^idk:v1:/);
  });

  test('Standard rechaza evento gratuito por entitlement server-side', async () => {
    const createResponse = await api.post('/api/superadmin/events', {
      headers: auth(standardToken),
      data: {
        name: `Standard Free ${Date.now()}`,
        dates: { startDate: new Date(Date.now() + 86400000).toISOString(), endDate: new Date(Date.now() + 172800000).toISOString() },
        location: { city: 'Buenos Aires' },
        settings: { capacity: 20, price: 0 },
        status: 'draft',
        registration_mode: 'custom',
      },
    });
    expect(createResponse.status()).toBe(201);
    const standardEvent = (await createResponse.json()).data.event;
    const publishResponse = await api.patch(`/api/superadmin/events/${standardEvent.id}`, {
      headers: auth(standardToken),
      data: { status: 'active' },
    });
    expect([403, 409]).toContain(publishResponse.status());
    expect((await publishResponse.json()).error.code).toBe('FEATURE_NOT_AVAILABLE');
  });

  test('bloquea acceso cross-tenant a evento y scanner', async () => {
    const eventResponse = await api.get(`/api/events/${fixture.eventB}/stats`, { headers: auth(organizerToken) });
    expect([403, 404]).toContain(eventResponse.status());

    const scanResponse = await api.post(`/api/events/${fixture.eventB}/scanner/scan`, {
      headers: auth(staffToken),
      data: { code: registration.qr_code },
    });
    expect([403, 404]).toContain(scanResponse.status());
  });
});

