import fs from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import './setup.js';
import { createRequire } from 'node:module';
import app from '../../src/app.js';
import db from './testDatabase.js';
import helpers from './helpers.js';

const require = createRequire(import.meta.url);
const mercadoPagoService = require('../../src/services/mercadoPagoService.js');
const appDb = require('../../src/config/database.js');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const { containsCanary, findSecretPropertyPaths } = require('../helpers/secretResponseAssertions');

const {
  prepareDatabase,
  resetDatabase,
  seedBaseFixtures,
  createUser,
  createEvent,
  authHeaders,
  getQrImagePath,
} = helpers;

let fixtures;
let databaseReady = false;

beforeAll(() => {
  // SAFETY CHECK: Prevent running tests against the production database!
  if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.includes('test')) {
    console.error("FATAL: Cannot run integration tests against a non-test database to prevent data loss!");
    process.exit(1);
  }

  try {
    prepareDatabase();
    databaseReady = true;
  } catch (error) {
    throw new Error(
      `No se pudo preparar la base de datos de tests. Verifica DATABASE_URL y que Postgres este disponible. ${error.message}`,
      { cause: error }
    );
  }
});

beforeEach(async () => {
  if (!databaseReady) {
    return;
  }

  await resetDatabase();
  fixtures = await seedBaseFixtures();
  vi.clearAllMocks();
});

afterAll(async () => {
  if (!databaseReady) {
    return;
  }

  await resetDatabase();
  await db.pool.end();
});

describe('Auth flow', () => {
  it('logs in and sets a refresh cookie', async () => {
    const response = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.accessToken).toBeTruthy();
    expect(response.headers['set-cookie'][0]).toContain('identifikte_refresh_token=');
  });

  it('rotates the refresh token on refresh', async () => {
    const agent = request.agent(app);

    const login = await agent.post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });

    const refresh = await agent.post('/api/auth/refresh').send({});

    expect(refresh.status).toBe(200);
    expect(refresh.body.success).toBe(true);
    expect(refresh.body.data.accessToken).toBeTruthy();
    expect(refresh.body.data.accessToken).not.toBe(login.body.data.accessToken);
    expect(refresh.headers['set-cookie'][0]).toContain('identifikte_refresh_token=');
    expect(refresh.headers['set-cookie'][0]).not.toBe(login.headers['set-cookie'][0]);
  });

  it('logs out and revokes the session', async () => {
    const agent = request.agent(app);

    const login = await agent.post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });

    const logout = await agent
      .post('/api/auth/logout')
      .set(authHeaders(login.body.data.accessToken))
      .send({});

    expect(logout.status).toBe(200);
    expect(logout.body.success).toBe(true);
    expect(logout.headers['set-cookie'][0]).toContain('identifikte_refresh_token=;');

    const refreshAfterLogout = await agent.post('/api/auth/refresh').send({});

    expect(refreshAfterLogout.status).toBe(400);
    expect(refreshAfterLogout.body.error.code).toBe('MISSING_TOKEN');
  });

  it('queues a password reset email job instead of sending inline', async () => {
    const response = await request(app).post('/api/auth/password-reset/request').send({
      email: fixtures.admin.email,
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    const jobs = await db.query(
      `
        SELECT job_type, recipient_email, status, attempts
        FROM email_jobs
        WHERE job_type = 'password_reset'
          AND recipient_email = $1
        ORDER BY created_at DESC
        LIMIT 1
      `,
      [fixtures.admin.email]
    );

    expect(jobs.rows.length).toBe(1);
    expect(jobs.rows[0].status).toBe('pending');
    expect(Number(jobs.rows[0].attempts)).toBe(0);
  });
});

describe('Observability endpoints', () => {
  it('exposes live and ready health checks', async () => {
    const liveResponse = await request(app).get('/health/live');
    expect(liveResponse.status).toBe(200);
    expect(liveResponse.body.status).toBe('ok');
    expect(liveResponse.body.service).toBe('identifikte-events-api');
    expect(liveResponse.body.runtime.uptimeSeconds).toBeGreaterThanOrEqual(0);

    const readyResponse = await request(app).get('/health/ready');
    expect(readyResponse.status).toBe(200);
    expect(readyResponse.body.status).toBe('ok');
    expect(readyResponse.body.checks.database.status).toBe('up');

    const healthResponse = await request(app).get('/health');
    expect(healthResponse.status).toBe(200);
    expect(healthResponse.body.status).toBe('ok');
    expect(healthResponse.body.checks.ready.status).toBe('up');
  });

  it('exposes Prometheus metrics', async () => {
    await request(app).get('/health');
    await request(app).get('/health/live');

    const metricsResponse = await request(app).get('/metrics');

    expect(metricsResponse.status).toBe(200);
    expect(metricsResponse.text).toContain('# HELP identifikte_http_requests_total');
    expect(metricsResponse.text).toContain('# HELP identifikte_http_request_duration_seconds');
    expect(metricsResponse.text).toContain('# HELP identifikte_http_errors_total');
    expect(metricsResponse.text).toContain('# HELP identifikte_process_resident_memory_bytes');
    expect(metricsResponse.text).toContain('# HELP identifikte_process_cpu_usage_ratio');
  });
});

describe('Boot hardening', () => {
  it('fails fast when Mercado Pago config is missing', () => {
    const indexPath = fileURLToPath(new URL('../../src/index.js', import.meta.url));
    const env = {
      ...process.env,
      NODE_ENV: 'test',
      PORT: process.env.PORT || '3000',
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ||
        'postgresql://testuser:testpassword@127.0.0.1:5433/identifikte_test',
      JWT_SECRET: process.env.TEST_JWT_SECRET || 'test-jwt-secret',
      JWT_REFRESH_SECRET: process.env.TEST_JWT_REFRESH_SECRET || 'test-refresh-secret',
      FRONTEND_URL: process.env.TEST_FRONTEND_URL || 'http://localhost:5173',
      PUBLIC_API_URL: process.env.TEST_PUBLIC_API_URL || 'http://localhost:3000',
      AUTH_COOKIE_SECURE: process.env.TEST_AUTH_COOKIE_SECURE || 'false',
      AUTH_COOKIE_SAMESITE: process.env.TEST_AUTH_COOKIE_SAMESITE || 'lax',
      MERCADOPAGO_CURRENCY_ID: process.env.TEST_MERCADOPAGO_CURRENCY_ID || 'ARS',
      LOG_LEVEL: 'silent',
      MERCADOPAGO_ACCESS_TOKEN: '',
    };

    delete env.MERCADOPAGO_WEBHOOK_URL;

    const result = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(indexPath)})`], {
      cwd: process.env.TEMP || 'C:\\tmp',
      env,
      encoding: 'utf8',
    });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Configuracion de Mercado Pago incompleta');
    expect(result.stderr).toContain('MERCADOPAGO_ACCESS_TOKEN');
    expect(result.stderr).toContain('MERCADOPAGO_WEBHOOK_URL');
  });
});

describe('RBAC', () => {
  it('stores the organization currency and exposes it as the public event default', async () => {
    const superadminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.superadmin.email,
      password: fixtures.password,
    });
    const organizationResult = await db.query(
      'SELECT organization_id FROM events WHERE id = $1',
      [fixtures.freeEvent.id]
    );
    const organizationId = organizationResult.rows[0].organization_id;

    const updateResponse = await request(app)
      .patch(`/api/superadmin/organizations/${organizationId}`)
      .set(authHeaders(superadminLogin.body.data.accessToken))
      .send({ currency: 'MXN' });

    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.currency).toBe('MXN');

    const publicEventResponse = await request(app).get(`/api/public/events/${fixtures.freeEvent.slug}`);
    expect(publicEventResponse.status).toBe(200);
    expect(publicEventResponse.body.data.event.organization.currency).toBe('MXN');

    const organization = await db.query('SELECT currency FROM organizations WHERE id = $1', [organizationId]);
    expect(organization.rows[0].currency).toBe('MXN');
  });

  it('allows superadmin and denies admin on superadmin routes', async () => {
    const superadminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.superadmin.email,
      password: fixtures.password,
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });

    const superadminResponse = await request(app)
      .get('/api/superadmin/events')
      .query({ page: 1, limit: 10 })
      .set(authHeaders(superadminLogin.body.data.accessToken));

    expect(superadminResponse.status).toBe(200);
    expect(Array.isArray(superadminResponse.body.data.events)).toBe(true);

    const deniedResponse = await request(app)
      .get('/api/superadmin/admins')
      .query({ page: 1, limit: 10 })
      .set(authHeaders(adminLogin.body.data.accessToken));

    expect(deniedResponse.status).toBe(403);
    expect(deniedResponse.body.error.code).toBe('FORBIDDEN');
  });

  it('lists admins with search and pagination', async () => {
    const superadminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.superadmin.email,
      password: fixtures.password,
    });

    await createUser({
      email: 'another.admin@example.test',
      password: fixtures.password,
      fullName: 'Another Admin',
      role: 'admin',
    });

    const response = await request(app)
      .get('/api/superadmin/admins')
      .query({ page: 1, limit: 1, search: 'admin' })
      .set(authHeaders(superadminLogin.body.data.accessToken));

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.admins.length).toBe(1);
    expect(response.body.data.pagination.total).toBe(2);
    expect(response.body.data.pagination.pages).toBe(2);
    expect(response.body.data.admins[0].email).toContain('admin');
  });

  it('creates the first event after admins are loaded independently of existing events', async () => {
    await db.query('TRUNCATE TABLE events_base CASCADE');

    const superadminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.superadmin.email,
      password: fixtures.password,
    });

    const adminsResponse = await request(app)
      .get('/api/superadmin/admins')
      .query({ page: 1, limit: 20 })
      .set(authHeaders(superadminLogin.body.data.accessToken));

    expect(adminsResponse.status).toBe(200);
    expect(adminsResponse.body.data.admins.length).toBeGreaterThan(0);

    const adminId = adminsResponse.body.data.admins[0].id;
    const createResponse = await request(app)
      .post('/api/superadmin/events')
      .set(authHeaders(superadminLogin.body.data.accessToken))
      .send({
        name: 'First Event',
        description: 'Created after clearing events',
        dates: {
          startDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          endDate: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
        },
        location: { address: 'Test venue' },
        settings: { capacity: 100, price: 0 },
        adminId,
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.body.data.event.id).toBeTruthy();
    expect(createResponse.body.data.event.admin_id).toBe(adminId);
  });
});

describe('Public registration', () => {
  it('never returns Mercado Pago secrets in public, event-settings, or superadmin responses', async () => {
    const tokenA = `SEC002_MP_ACCESS_TOKEN_A_${crypto.randomBytes(32).toString('hex')}`;
    const tokenB = `SEC002_MP_ACCESS_TOKEN_B_${crypto.randomBytes(32).toString('hex')}`;
    const expectSanitized = (response) => {
      expect(findSecretPropertyPaths(response.body)).toEqual([]);
      expect(containsCanary(response.body, tokenA)).toBe(false);
      expect(containsCanary(response.body, tokenB)).toBe(false);
    };

    const uncachedPublicSlug = `sec002-${crypto.randomBytes(12).toString('hex')}`;
    await db.query(
      `UPDATE events SET slug = $2, settings = settings || $3::jsonb WHERE id = $1`,
      [fixtures.freeEvent.id, uncachedPublicSlug, JSON.stringify({
        payment_methods: {
          mercado_pago: { enabled: true, access_token: tokenA, public_key: 'public-fixture' },
          manual: { enabled: true, alias: 'fixture.alias' },
        },
      })]
    );

    const publicResponse = await request(app).get(`/api/public/events/${uncachedPublicSlug}`);
    expect(publicResponse.status).toBe(200);
    expectSanitized(publicResponse);
    expect(publicResponse.body.data.event.settings.payment_methods.mercado_pago).toEqual({
      enabled: true,
      public_key: 'public-fixture',
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });
    const adminSettingsResponse = await request(app)
      .get(`/api/events/${fixtures.freeEvent.id}/settings`)
      .set(authHeaders(adminLogin.body.data.accessToken));
    expect(adminSettingsResponse.status).toBe(200);
    expectSanitized(adminSettingsResponse);
    expect(adminSettingsResponse.body.data.event.settings).not.toHaveProperty('payment_methods');
    const adminEventList = await request(app)
      .get('/api/superadmin/events')
      .query({ page: 1, limit: 20 })
      .set(authHeaders(adminLogin.body.data.accessToken));
    expect(adminEventList.status).toBe(200);
    expectSanitized(adminEventList);
    for (const listedEvent of adminEventList.body.data.events) {
      expect(listedEvent.settings).not.toHaveProperty('payment_methods');
    }

    await createUser({
      email: 'owner@example.test',
      password: fixtures.password,
      fullName: 'Organization Owner',
      role: 'owner',
    });
    const ownerLogin = await request(app).post('/api/auth/login').send({
      email: 'owner@example.test',
      password: fixtures.password,
    });
    const ownerSettingsResponse = await request(app)
      .get(`/api/events/${fixtures.freeEvent.id}/settings`)
      .set(authHeaders(ownerLogin.body.data.accessToken));
    expect(ownerSettingsResponse.status).toBe(200);
    expectSanitized(ownerSettingsResponse);
    expect(ownerSettingsResponse.body.data.event.settings.payment_methods.mercado_pago.access_token_configured).toBe(true);

    const superadminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.superadmin.email,
      password: fixtures.password,
    });
    const superadminEventsResponse = await request(app)
      .get('/api/superadmin/events')
      .query({ page: 1, limit: 20 })
      .set(authHeaders(superadminLogin.body.data.accessToken));
    expect(superadminEventsResponse.status).toBe(200);
    expectSanitized(superadminEventsResponse);
    expect(superadminEventsResponse.body.data.events.some((event) => (
      event.settings.payment_methods?.mercado_pago?.access_token_configured === true
    ))).toBe(true);

    const createdEvent = await request(app)
      .post('/api/superadmin/events')
      .set(authHeaders(superadminLogin.body.data.accessToken))
      .send({
        name: 'Credential Isolation Event',
        description: 'Unique event fixture for a write-only credential security regression.',
        dates: {
          startDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          endDate: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
        },
        location: { name: 'Test venue' },
        settings: {
          capacity: 50,
          price: 1500,
          payment_methods: { mercado_pago: { enabled: true, access_token: tokenA, public_key: 'public-fixture' } },
        },
        adminId: fixtures.admin.id,
      });
    expect(createdEvent.status).toBe(201);
    expectSanitized(createdEvent);
    expect(createdEvent.body.data.event.settings.payment_methods.mercado_pago.access_token_configured).toBe(true);

    const updatedEvent = await request(app)
      .patch(`/api/superadmin/events/${createdEvent.body.data.event.id}`)
      .set(authHeaders(superadminLogin.body.data.accessToken))
      .send({ settings: { payment_methods: { mercado_pago: { enabled: true, access_token: '', public_key: 'public-updated' } } } });
    expect(updatedEvent.status).toBe(200);
    expectSanitized(updatedEvent);
    expect(updatedEvent.body.data.event.settings.payment_methods.mercado_pago.access_token_configured).toBe(true);

    const replacementEvent = await request(app)
      .patch(`/api/superadmin/events/${createdEvent.body.data.event.id}`)
      .set(authHeaders(superadminLogin.body.data.accessToken))
      .send({ settings: { payment_methods: { mercado_pago: { enabled: true, access_token: tokenB, public_key: 'public-replaced' } } } });
    expect(replacementEvent.status).toBe(200);
    expectSanitized(replacementEvent);
    expect(replacementEvent.body.data.event.settings.payment_methods.mercado_pago.access_token_configured).toBe(true);
    const storedReplacement = await db.query('SELECT settings FROM events WHERE id = $1', [createdEvent.body.data.event.id]);
    expect(storedReplacement.rows[0].settings.payment_methods.mercado_pago.access_token).toBe(tokenB);

    const eventId = createdEvent.body.data.event.id;
    const eventOrganization = await db.query('SELECT organization_id FROM events WHERE id = $1', [eventId]);
    let auditRows = { rows: [] };
    const auditDeadline = Date.now() + 2000;
    while (auditRows.rows.length < 3 && Date.now() < auditDeadline) {
      auditRows = await db.query(
        `SELECT * FROM audit_logs WHERE entity = 'event' AND entity_id = $1 ORDER BY timestamp`,
        [eventId]
      );
      if (auditRows.rows.length < 3) await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(auditRows.rows.map((row) => row.action)).toEqual(['create_event', 'edit_event', 'edit_event']);
    for (const row of auditRows.rows) {
      expect(row.user_id).toBe(fixtures.superadmin.id);
      expect(row.role).toBe('superadmin');
      expect(row.entity).toBe('event');
      expect(row.entity_id).toBe(eventId);
      expect(row.event_id).toBe(eventId);
      expect(row.organization_id).toBe(eventOrganization.rows[0].organization_id);
      expect(findSecretPropertyPaths(row.details)).toEqual([]);
    }
    expect(containsCanary(auditRows.rows, tokenA)).toBe(false);
    expect(containsCanary(auditRows.rows, tokenB)).toBe(false);
  });

  const waitForCondition = async (condition, timeoutMs = 2000) => {
    const startedAt = Date.now();

    while (!condition()) {
      if (Date.now() - startedAt > timeoutMs) {
        throw new Error('Timed out waiting for the registration flow to reach the expected state');
      }

      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  };

  it('creates a free registration and generates a QR', async () => {
    const eventResponse = await request(app).get(`/api/public/events/${fixtures.freeEvent.slug}`);

    if (eventResponse.status !== 200) {
      console.log('TEST FAILED. RESPONSE:', eventResponse.body);
    }
    expect(eventResponse.status).toBe(200);
    expect(eventResponse.body.data.event.slug).toBe(fixtures.freeEvent.slug);

    const registrationResponse = await request(app)
      .post(`/api/public/events/${fixtures.freeEvent.slug}/registrations`)
      .send({
        full_name: 'Public Guest',
        email: 'guest@example.test',
        phone: '+54 11 5555 1234',
        ticket_type: 'General',
        additional_data: {},
      });

    expect(registrationResponse.status).toBe(201);
    expect(registrationResponse.body.success).toBe(true);
    expect(registrationResponse.body.data.registration.payment_status).toBe('paid');
    expect(registrationResponse.body.data.registration.qr_code).toBeTruthy();
    expect(registrationResponse.body.data.registration.qr_image_url).toContain(
      registrationResponse.body.data.registration.qr_code
    );

    await expect(
      fs.access(getQrImagePath(registrationResponse.body.data.registration.qr_code))
    ).resolves.toBeUndefined();

    const jobs = await db.query(
      `
        SELECT job_type, recipient_email, status, attempts
        FROM email_jobs
        WHERE job_type = 'registration_qr'
          AND recipient_email = $1
        ORDER BY created_at DESC
        LIMIT 1
      `,
      ['guest@example.test']
    );

    expect(jobs.rows.length).toBe(1);
    expect(jobs.rows[0].status).toBe('pending');
    expect(Number(jobs.rows[0].attempts)).toBe(0);
  });

  it('shows finished events publicly but rejects new registrations', async () => {
    const finishedEvent = await createEvent({
      superadminId: fixtures.superadmin.id,
      adminId: fixtures.admin.id,
      name: 'Finished Public Event',
      slug: 'finished-public-event',
      price: 0,
      capacity: 50,
      status: 'finished',
    });

    const eventResponse = await request(app).get(`/api/public/events/${finishedEvent.slug}`);

    expect(eventResponse.status).toBe(200);
    expect(eventResponse.body.data.event.slug).toBe(finishedEvent.slug);
    expect(eventResponse.body.data.event.status).toBe('finished');

    const registrationResponse = await request(app)
      .post(`/api/public/events/${finishedEvent.slug}/registrations`)
      .send({
        full_name: 'Late Guest',
        email: 'late-guest@example.test',
        phone: '+54 11 5555 7777',
        ticket_type: 'General',
        additional_data: {},
      });

    expect(registrationResponse.status).toBe(410);
    expect(registrationResponse.body.error.code).toBe('EVENT_FINISHED');
    expect(registrationResponse.body.error.message).toContain('finalizo');
  });

  it('prevents overbooking when two paid registrations race for the last seat', async () => {
    const limitedEvent = await createEvent({
      superadminId: fixtures.superadmin.id,
      adminId: fixtures.admin.id,
      name: 'Limited Capacity Event',
      slug: 'limited-capacity-event',
      price: 1500,
      capacity: 1,
    });

    const checkoutGate = {};
    checkoutGate.promise = new Promise((resolve) => {
      checkoutGate.resolve = resolve;
    });

    mercadoPagoService.createCheckoutPreference.mockImplementationOnce(async () => {
      await checkoutGate.promise;

      return {
        preferenceId: 'pref_concurrency_test',
        checkoutUrl: 'https://example.com/checkout',
        sandboxCheckoutUrl: 'https://example.com/sandbox',
      };
    });

    const firstResponsePromise = request(app)
      .post(`/api/public/events/${limitedEvent.slug}/registrations`)
      .send({
        full_name: 'Concurrent Guest One',
        email: 'concurrent-1@example.test',
        phone: '+54 11 5555 0001',
        ticket_type: 'General',
        additional_data: {},
      })
      .then((response) => response);

    await waitForCondition(() => mercadoPagoService.createCheckoutPreference.mock.calls.length === 1);

    const secondResponsePromise = request(app)
      .post(`/api/public/events/${limitedEvent.slug}/registrations`)
      .send({
        full_name: 'Concurrent Guest Two',
        email: 'concurrent-2@example.test',
        phone: '+54 11 5555 0002',
        ticket_type: 'General',
        additional_data: {},
      })
      .then((response) => response);

    await new Promise((resolve) => setTimeout(resolve, 25));
    checkoutGate.resolve();

    const [firstResponse, secondResponse] = await Promise.all([
      firstResponsePromise,
      secondResponsePromise,
    ]);

    const responses = [firstResponse, secondResponse].sort((a, b) => a.status - b.status);

    expect(responses[0].status).toBe(201);
    expect(responses[0].body.success).toBe(true);
    expect(responses[1].status).toBe(409);
    expect(responses[1].body.error.code).toBe('SOLD_OUT');

    const countResult = await db.query(
      `
        SELECT COUNT(*) AS total
        FROM registrations
        WHERE event_id = $1
      `,
      [limitedEvent.id]
    );

    expect(Number(countResult.rows[0].total)).toBe(1);
  });
});

describe('Mercado Pago webhook', () => {
  it('marks a pending registration as paid and generates a QR', async () => {
    mercadoPagoService.fetchPayment.mockResolvedValue({
      id: 'payment-123',
      status: 'approved',
      external_reference: fixtures.pendingRegistration.id,
      transaction_amount: 1500,
      total_amount: 1500,
    });

    const webhookResponse = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .send({ data: { id: 'payment-123' } });

    expect(webhookResponse.status).toBe(200);
    expect(webhookResponse.body.success).toBe(true);
    expect(webhookResponse.body.data.paymentStatus).toBe('paid');
    expect(mercadoPagoService.fetchPayment).toHaveBeenCalledWith('payment-123');

    const result = await db.query(
      `
        SELECT payment_status, payment_id, qr_code, qr_image_url
        FROM registrations
        WHERE id = $1
        LIMIT 1
      `,
      [fixtures.pendingRegistration.id]
    );

    expect(result.rows[0].payment_status).toBe('paid');
    expect(result.rows[0].payment_id).toBe('payment-123');
    expect(result.rows[0].qr_code).toBeTruthy();
    expect(result.rows[0].qr_image_url).toContain(result.rows[0].qr_code);
  });
});

describe('QR generation and check-in', () => {
  it('generates a QR on mark-paid and validates it on scan', async () => {
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email,
      password: fixtures.password,
    });
    const staffLogin = await request(app).post('/api/auth/login').send({
      email: fixtures.staffUser.email,
      password: fixtures.password,
    });

    const markPaidResponse = await request(app)
      .post(
        `/api/events/${fixtures.paidEvent.id}/registrations/${fixtures.pendingRegistration.id}/mark-paid`
      )
      .set(authHeaders(adminLogin.body.data.accessToken))
      .send({ notes: 'Pago en puerta' });

    expect(markPaidResponse.status).toBe(200);
    expect(markPaidResponse.body.data.qrGenerated).toBe(true);

    const qrCode = markPaidResponse.body.data.registration.qr_code;
    expect(qrCode).toBeTruthy();

    await expect(fs.access(getQrImagePath(qrCode))).resolves.toBeUndefined();

    const scanResponse = await request(app)
      .post(`/api/events/${fixtures.paidEvent.id}/scanner/scan`)
      .set(authHeaders(staffLogin.body.data.accessToken))
      .send({ code: qrCode });

    expect(scanResponse.status).toBe(200);
    expect(scanResponse.body.data.status).toBe('valid');
    expect(scanResponse.body.data.registration.checked_in).toBe(true);

    const scanResult = await db.query(
      `
        SELECT checked_in, checked_in_at, qr_code
        FROM registrations
        WHERE id = $1
        LIMIT 1
      `,
      [fixtures.pendingRegistration.id]
    );

    expect(scanResult.rows[0].checked_in).toBe(true);
    expect(scanResult.rows[0].qr_code).toBe(qrCode);

    const scanLog = await db.query(
      `
        SELECT id
        FROM scans
        WHERE registration_id = $1
        LIMIT 1
      `,
      [fixtures.pendingRegistration.id]
    );

    expect(scanLog.rows.length).toBe(1);
  });
});
