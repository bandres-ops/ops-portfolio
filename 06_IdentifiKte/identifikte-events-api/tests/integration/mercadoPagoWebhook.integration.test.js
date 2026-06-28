import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import crypto from 'crypto';
import './setup.js';
import { createRequire } from 'node:module';
import app from '../../src/app.js';
import db from '../../src/config/database.js';
import helpers from './helpers.js';

const require = createRequire(import.meta.url);
const mercadoPagoService = require('../../src/services/mercadoPagoService.js');

const {
  prepareDatabase,
  resetDatabase,
  seedBaseFixtures,
} = helpers;

let fixtures;
const WEBHOOK_SECRET = 'test-secret';

vi.mock('../../src/config/appConfig.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    MERCADOPAGO_WEBHOOK_SECRET: WEBHOOK_SECRET,
  };
});

beforeAll(() => {
  prepareDatabase();
  process.env.MERCADOPAGO_WEBHOOK_SECRET = WEBHOOK_SECRET;
});

beforeEach(async () => {
  await resetDatabase();
  fixtures = await seedBaseFixtures();
  vi.clearAllMocks();
});

afterAll(async () => {
  await db.pool.end();
  delete process.env.MERCADOPAGO_WEBHOOK_SECRET;
});

describe('Mercado Pago Webhook Security', () => {
  const generateSignatureHeaders = (dataId, ts = Math.floor(Date.now() / 1000)) => {
    const requestId = 'req-123';
    const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
    const hmac = crypto.createHmac('sha256', WEBHOOK_SECRET).update(manifest).digest('hex');
    
    return {
      'x-signature': `ts=${ts},v1=${hmac}`,
      'x-request-id': requestId,
    };
  };

  it('rejects webhook if signature is missing', async () => {
    const response = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .send({ data: { id: 'payment-123' } });

    expect(response.status).toBe(403);
    expect(response.body.error).toBe('Faltan cabeceras o datos de firma de Mercado Pago');
  });

  it('rejects webhook if signature is invalid', async () => {
    const ts = Math.floor(Date.now() / 1000);
    const response = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set({
        'x-signature': `ts=${ts},v1=badhmac`,
        'x-request-id': 'req-123'
      })
      .send({ data: { id: 'payment-123' } });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('MERCADOPAGO_SIGNATURE_MISMATCH');
  });

  it('rejects webhook if it is a replay attack (old timestamp)', async () => {
    const oldTs = Math.floor(Date.now() / 1000) - 1000; // 16 mins ago
    const headers = generateSignatureHeaders('payment-123', oldTs);

    const response = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set(headers)
      .send({ data: { id: 'payment-123' } });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('MERCADOPAGO_TIMESTAMP_EXPIRED');
  });

  it('processes webhook successfully with valid signature and validates event mismatch', async () => {
    mercadoPagoService.fetchPayment.mockResolvedValue({
      id: 'payment-123',
      status: 'approved',
      external_reference: fixtures.pendingRegistration.id,
      transaction_amount: 1500,
      currency_id: 'ARS',
      metadata: { event_id: 'another-event-id' } // Mismatch!
    });

    const headers = generateSignatureHeaders('payment-123');

    const response = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set(headers)
      .send({ data: { id: 'payment-123' } });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_MISMATCH');
  });

  it('processes webhook successfully with valid signature and validates currency mismatch', async () => {
    mercadoPagoService.fetchPayment.mockResolvedValue({
      id: 'payment-123',
      status: 'approved',
      external_reference: fixtures.pendingRegistration.id,
      transaction_amount: 1500,
      currency_id: 'USD', // Mismatch!
      metadata: { event_id: fixtures.paidEvent.id }
    });

    const headers = generateSignatureHeaders('payment-123');

    const response = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set(headers)
      .send({ data: { id: 'payment-123' } });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CURRENCY_MISMATCH');
  });

  it('returns 200 early (idempotency) if already paid', async () => {
    // Mark as paid first
    await db.query(`UPDATE registrations SET payment_status = 'paid' WHERE id = $1`, [fixtures.pendingRegistration.id]);

    mercadoPagoService.fetchPayment.mockResolvedValue({
      id: 'payment-123',
      status: 'approved',
      external_reference: fixtures.pendingRegistration.id,
      transaction_amount: 1500,
      currency_id: 'ARS',
      metadata: { event_id: fixtures.paidEvent.id }
    });

    const headers = generateSignatureHeaders('payment-123');

    const response = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set(headers)
      .send({ data: { id: 'payment-123' } });

    expect(response.status).toBe(200);
    expect(response.body.ignored).toBe(true);
    expect(response.body.reason).toBe('already_paid');
  });
});
