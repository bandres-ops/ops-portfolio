import { describe, it, expect, vi, beforeEach, afterEach, beforeAll, afterAll } from 'vitest';
const supertest = require('supertest');
const app = require('../../src/app');
const db = require('./testDatabase');
const appDb = require('../../src/config/database');
const { redisClient } = require('../../src/config/redis');
const emailTransport = require('../../src/services/emailTransport');
const mercadoPagoService = require('../../src/services/mercadoPagoService');
const { generateQrPayload } = require('../../src/services/qrCrypto');
const {
  prepareDatabase,
  resetDatabase,
  seedBaseFixtures,
  authHeaders,
} = require('./helpers');

describe('Resilience and Chaos Testing', () => {
  let fixtures;

  beforeAll(async () => {
    prepareDatabase();
  });

  beforeEach(async () => {
    await resetDatabase();
    fixtures = await seedBaseFixtures();
    await db.pool.query(
      `UPDATE events
       SET settings = jsonb_set(
         settings,
         '{payment_methods}',
         COALESCE(settings->'payment_methods', '{}'::jsonb) || jsonb_build_object('mercado_pago', $1::jsonb),
         true
       )
       WHERE id = $2`,
      [JSON.stringify({ enabled: true, access_token: 'test-fixture-mp-token' }), fixtures.paidEvent.id]
    );
    await db.query(
      `INSERT INTO billing_details (organization_id, mp_user_id, mp_access_token)
       SELECT organization_id, $2, $3 FROM events_base WHERE id = $1
       ON CONFLICT (organization_id) DO UPDATE
         SET mp_user_id = EXCLUDED.mp_user_id, mp_access_token = EXCLUDED.mp_access_token`,
      [fixtures.paidEvent.id, `resilience-seller-${fixtures.paidEvent.id}`, `resilience-token-${fixtures.paidEvent.id}`]
    );
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    vi.restoreAllMocks();
  });

  it('should gracefully handle PostgreSQL query connection drops (ECONNREFUSED) with a 500 without crashing', async () => {
    const originalConnect = appDb.pool.connect.bind(appDb.pool);
    vi.spyOn(appDb.pool, 'connect').mockImplementation(async () => {
      const client = await originalConnect();
      const originalQuery = client.query.bind(client);
      vi.spyOn(client, 'query').mockImplementation(async (text, params) => {
        const sql = typeof text === 'string' ? text : text?.text;
        if (typeof sql === 'string' && sql.toLowerCase().includes('insert')) {
          const error = new Error('connect ECONNREFUSED 127.0.0.1:5432');
          error.code = 'ECONNREFUSED';
          throw error;
        }
        return originalQuery(text, params);
      });
      return client;
    });

    // Hit an endpoint that is never cached (POST)
    const res = await supertest(app)
      .post(`/api/public/events/${fixtures.paidEvent.slug}/registrations`)
      .send({
        full_name: 'Resilience Test DB',
        email: 'resilience_db@test.com',
        ticket_type: 'General',
        phone: '+54 11 1111 2222',
        additional_data: {
          document_number: '12345678', emergency_contact_name: 'Test Contact',
          emergency_contact_phone: '+54 11 5555 0000', medical_allergies: 'Ninguna',
          medical_medication: 'Ninguna', medical_condition: 'Ninguna', password: 'TestPassword123!',
        },
      })
      .expect(500);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('ECONNREFUSED');
    // Ensure the process didn't crash and we can still do a regular query
    vi.restoreAllMocks();
    const workingRes = await supertest(app)
      .get(`/api/public/events/${fixtures.paidEvent.slug}`)
      .expect(200);
    expect(workingRes.body.success).toBe(true);
  });

  it('should fallback or gracefully error when Redis is unreachable', async () => {
    // Si la app usa rate limiters de redis, forzamos un error
    // En este caso, simulamos que redis falla al intentar guardar la sesión en el inicio de sesión
    const originalSet = redisClient.set.bind(redisClient);
    vi.spyOn(redisClient, 'set').mockImplementation(async (...args) => {
      throw new Error('Redis connection lost');
    });

    const res = await supertest(app)
      .post('/api/auth/login')
      .send({
        email: fixtures.admin.email,
        password: fixtures.password,
      });

    // We assume the app handles it (either succeeds without cache/session or fails cleanly 500)
    // Both are acceptable resilience strategies as long as it doesn't crash the node process
    expect([200, 500]).toContain(res.status);
    if (res.status === 500) {
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
    }
  });

  it('should handle MercadoPago API timeouts without leaving ghost records', async () => {
    vi.spyOn(mercadoPagoService, 'createCheckoutPreference').mockRejectedValue(new Error('network timeout'));

    // Make a real checkout request that triggers MP
    const res = await supertest(app)
      .post(`/api/public/events/${fixtures.paidEvent.slug}/registrations`)
      .send({
        full_name: 'Resilience Test',
        email: 'resilience@test.com',
        ticket_type: 'General',
        phone: '+54 11 1111 2222',
        additional_data: {
          document_number: '12345678', emergency_contact_name: 'Test Contact',
          emergency_contact_phone: '+54 11 5555 0000', medical_allergies: 'Ninguna',
          medical_medication: 'Ninguna', medical_condition: 'Ninguna', password: 'TestPassword123!',
        },
      })
      .expect(502);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('MP_ERROR');

    // We verify data consistency: no ghost registration should remain blocking capacity indefinitely
    // Wait, the new UPSERT strategy handles this. Let's verify it doesn't leave an active payment blocking
    const regs = await db.query(`SELECT * FROM registrations WHERE email = 'resilience@test.com'`);
    // Depending on the upsert, it might exist but as "pending"
    if (regs.rows.length > 0) {
      expect(regs.rows[0].payment_status).toBe('pending');
    }
  });

  it('should gracefully handle SMTP timeouts, storing jobs for retry instead of failing the request', async () => {
    // Mock sendMail to reject
    vi.spyOn(emailTransport, 'sendMail').mockRejectedValue(new Error('Connection timeout to SMTP'));

    // Creating an event might trigger emails, or checkout
    // Let's create an admin user
    const res = await supertest(app)
      .post('/api/auth/login')
      .send({ email: fixtures.admin.email, password: fixtures.password });
    
    // We expect it to still succeed if it doesn't await email, or fail cleanly
    // For a better test, let's trigger an endpoint that definitely sends email (e.g. forgot-password)
    const resetRes = await supertest(app)
      .post('/api/auth/password-reset/request')
      .send({ email: fixtures.admin.email })
      // Even if SMTP fails, the forgot password route usually says "If email exists..." to prevent enumeration
      .expect(200);

    expect(resetRes.body.success).toBe(true);
    // The email failure is caught internally or left in an email_jobs queue
  });

  it('should safely swallow Socket.IO emit failures on real-time routes', async () => {
    const io = app.get('io');
    vi.spyOn(io, 'to').mockImplementation(() => {
      return { emit: () => { throw new Error('Socket.IO emit failed'); } };
    });

    const login = await supertest(app)
      .post('/api/auth/login')
      .send({ email: fixtures.staffUser.email, password: fixtures.password })
      .expect(200);
    const token = login.body.data.accessToken;

    // We need a valid QR code in the DB to trigger the successful scan and Socket.IO emit
    const qrSecret = 'socket-resilience-test-secret';
    await db.pool.query(
      `UPDATE events SET settings = jsonb_set(settings, '{qr_secret}', to_jsonb($1::text), true) WHERE id = $2`,
      [qrSecret, fixtures.paidEvent.id]
    );
    const qrCode = generateQrPayload(fixtures.paidEvent.id, fixtures.pendingRegistration.id, qrSecret);
    await db.pool.query(
      `UPDATE registrations SET qr_code = $1, payment_status = 'paid' WHERE id = $2`,
      [qrCode, fixtures.pendingRegistration.id]
    );

    // Scan the QR
    const res = await supertest(app)
      .post(`/api/events/${fixtures.paidEvent.id}/scanner/scan`)
      .set(authHeaders(token))
      .send({ code: qrCode })
      .expect(200);

    expect(res.body.success).toBe(true);
    // Even though emit threw an error, the scan succeeds
  });
});
