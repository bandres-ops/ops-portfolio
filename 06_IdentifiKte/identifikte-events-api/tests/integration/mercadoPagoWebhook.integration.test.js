import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import crypto from 'crypto';
import './setup.js';
import { createRequire } from 'node:module';
import app from '../../src/app.js';
import db from './testDatabase.js';
import helpers from './helpers.js';

const require = createRequire(import.meta.url);
const mercadoPagoService = require('../../src/services/mercadoPagoService.js');

const {
  prepareDatabase,
  resetDatabase,
  seedBaseFixtures,
} = helpers;

let fixtures;
const WEBHOOK_SECRET = 'integration-test-webhook-secret';
let testSellerId;
let testSellerToken;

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
  testSellerId = `ticketing-user-${fixtures.paidEvent.id}`;
  testSellerToken = `ticketing-token-${fixtures.paidEvent.id}`;
  await db.query(
    `INSERT INTO billing_details (organization_id, mp_user_id, mp_access_token)
     SELECT organization_id, $2, $3 FROM events_base WHERE id = $1
     ON CONFLICT (organization_id) DO UPDATE
       SET mp_user_id = EXCLUDED.mp_user_id, mp_access_token = EXCLUDED.mp_access_token`,
    [fixtures.paidEvent.id, testSellerId, testSellerToken]
  );
  vi.clearAllMocks();
});

afterAll(async () => {
  await db.pool.end();
  delete process.env.MERCADOPAGO_WEBHOOK_SECRET;
});

describe('Mercado Pago Webhook Security', () => {
  const generateSignatureHeaders = (dataId, ts = Math.floor(Date.now() / 1000), requestId = 'req-123') => {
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
      .send({ data: { id: 'payment-123' }, user_id: testSellerId });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('MERCADOPAGO_TIMESTAMP_EXPIRED');
  });

  it('fails closed when a signed webhook has no resolvable seller identity', async () => {
    mercadoPagoService.fetchPayment.mockResolvedValue({
      id: 'payment-unresolved-seller',
      status: 'approved',
      collector_id: testSellerId,
      external_reference: fixtures.pendingRegistration.id,
      transaction_amount: 1500,
      currency_id: 'ARS',
      metadata: { event_id: fixtures.paidEvent.id },
    });

    const response = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set(generateSignatureHeaders('payment-unresolved-seller'))
      .send({ data: { id: 'payment-unresolved-seller' }, type: 'payment' });

    expect(response.status).toBe(503);
    expect(response.body.code).toBe('MERCADOPAGO_SELLER_IDENTITY_UNRESOLVED');
    expect(mercadoPagoService.fetchPayment).not.toHaveBeenCalled();
    const registration = await db.query(
      'SELECT payment_status, qr_code FROM registrations WHERE id = $1',
      [fixtures.pendingRegistration.id]
    );
    expect(registration.rows[0]).toEqual({ payment_status: 'pending', qr_code: null });
  });

  it('processes webhook successfully with valid signature and validates event mismatch', async () => {
    mercadoPagoService.fetchPayment.mockResolvedValue({
      id: 'payment-123',
      collector_id: testSellerId,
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
      .send({ data: { id: 'payment-123' }, user_id: testSellerId });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_MISMATCH');
  });

  it('processes webhook successfully with valid signature and validates currency mismatch', async () => {
    mercadoPagoService.fetchPayment.mockResolvedValue({
      id: 'payment-123',
      collector_id: testSellerId,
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
      .send({ data: { id: 'payment-123' }, user_id: testSellerId });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CURRENCY_MISMATCH');
  });

  it.each([
    ['refunded', 'refunded'],
    ['charged_back', 'charged_back'],
    ['cancelled', 'cancelled'],
  ])('reacts to a total %s webhook by invalidating the ticket QR', async (providerStatus, expectedStatus) => {
    await db.query(
      `UPDATE registrations
       SET payment_status = 'paid',
           payment_id = $2,
           provider_payment_id = $2,
           buyer_total = 1500,
           currency = 'ARS',
           qr_code = 'idk:v1:existing-qr',
           qr_image_url = '/uploads/existing-qr.png'
       WHERE id = $1`,
      [fixtures.pendingRegistration.id, `payment-${providerStatus}`]
    );

    mercadoPagoService.fetchPayment.mockResolvedValueOnce({
      id: `payment-${providerStatus}`,
      collector_id: testSellerId,
      status: providerStatus,
      external_reference: fixtures.pendingRegistration.id,
      transaction_amount: 1500,
      currency_id: 'ARS',
      metadata: { event_id: fixtures.pendingRegistration.event_id },
    });
    if (providerStatus === 'refunded') {
      mercadoPagoService.fetchPaymentRefunds.mockResolvedValueOnce([
        { id: 'refund-total-fixture', amount: 1500, status: 'approved' },
      ]);
    }

    const response = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set(generateSignatureHeaders(`payment-${providerStatus}`, undefined, `request-${providerStatus}`))
      .send({ data: { id: `payment-${providerStatus}` }, user_id: testSellerId, type: 'payment' });

    expect(response.status).toBe(200);
    expect(response.body.data.paymentStatus).toBe(expectedStatus);

    const registration = await db.query(
      `SELECT payment_status, checked_in, qr_code, qr_image_url
       FROM registrations WHERE id = $1`,
      [fixtures.pendingRegistration.id]
    );
    expect(registration.rows[0]).toMatchObject({
      payment_status: expectedStatus,
      checked_in: false,
      qr_code: null,
      qr_image_url: null,
    });

    mercadoPagoService.fetchPayment.mockResolvedValueOnce({
      id: `late-${providerStatus}`,
      collector_id: testSellerId,
      status: 'approved',
      external_reference: fixtures.pendingRegistration.id,
      transaction_amount: 1500,
      currency_id: 'ARS',
      metadata: { event_id: fixtures.pendingRegistration.event_id },
    });
    const lateResponse = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set(generateSignatureHeaders(`late-${providerStatus}`, undefined, `late-request-${providerStatus}`))
      .send({ data: { id: `late-${providerStatus}` }, user_id: testSellerId, type: 'payment' });

    expect(lateResponse.status).toBe(200);
    expect(lateResponse.body.reason).toBe('terminal_state_immutable');
    const unchanged = await db.query('SELECT payment_status, qr_code FROM registrations WHERE id = $1', [fixtures.pendingRegistration.id]);
    expect(unchanged.rows[0]).toEqual({ payment_status: expectedStatus, qr_code: null });
  });

  it('rejects a partial refund snapshot instead of treating it as a total refund', async () => {
    await db.query(
      `UPDATE registrations
       SET payment_status = 'paid', buyer_total = 1500, currency = 'ARS', qr_code = 'idk:v1:existing-qr'
       WHERE id = $1`,
      [fixtures.pendingRegistration.id]
    );

    mercadoPagoService.fetchPayment.mockResolvedValueOnce({
      id: 'payment-partial-refund',
      collector_id: testSellerId,
      status: 'refunded',
      external_reference: fixtures.pendingRegistration.id,
      transaction_amount: 500,
      currency_id: 'ARS',
      metadata: { event_id: fixtures.pendingRegistration.event_id },
    });
    const response = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set(generateSignatureHeaders('payment-partial-refund', undefined, 'request-partial-refund'))
      .send({ data: { id: 'payment-partial-refund' }, user_id: testSellerId, type: 'payment' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('AMOUNT_MISMATCH');
    const registration = await db.query('SELECT payment_status, qr_code FROM registrations WHERE id = $1', [fixtures.pendingRegistration.id]);
    expect(registration.rows[0]).toEqual({ payment_status: 'paid', qr_code: 'idk:v1:existing-qr' });
  });

  it('processes a refund even when the ticket was already used, preserving check-in history', async () => {
    await db.query(
      `UPDATE registrations
       SET payment_status = 'paid', checked_in = true, checked_in_at = NOW(), buyer_total = 1500,
           currency = 'ARS', qr_code = 'idk:v1:used-qr', qr_image_url = '/uploads/used-qr.png'
       WHERE id = $1`,
      [fixtures.pendingRegistration.id]
    );

    mercadoPagoService.fetchPayment.mockResolvedValueOnce({
      id: 'payment-used-refund',
      collector_id: testSellerId,
      status: 'refunded',
      external_reference: fixtures.pendingRegistration.id,
      transaction_amount: 1500,
      currency_id: 'ARS',
      metadata: { event_id: fixtures.pendingRegistration.event_id },
    });
    mercadoPagoService.fetchPaymentRefunds.mockResolvedValueOnce([
      { id: 'refund-used-fixture', amount: 1500, status: 'approved' },
    ]);

    const response = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set(generateSignatureHeaders('payment-used-refund', undefined, 'request-used-refund'))
      .send({ data: { id: 'payment-used-refund' }, user_id: testSellerId, type: 'payment' });

    expect(response.status).toBe(200);
    const registration = await db.query('SELECT payment_status, checked_in, qr_code FROM registrations WHERE id = $1', [fixtures.pendingRegistration.id]);
    expect(registration.rows[0]).toEqual({ payment_status: 'refunded', checked_in: true, qr_code: null });
  });

  it('returns 200 early (idempotency) if already paid', async () => {
    // Mark as paid first
    await db.query(`UPDATE registrations SET payment_status = 'paid' WHERE id = $1`, [fixtures.pendingRegistration.id]);

    mercadoPagoService.fetchPayment.mockResolvedValue({
      id: 'payment-123',
      collector_id: testSellerId,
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
      .send({ data: { id: 'payment-123' }, user_id: testSellerId });

    expect(response.status).toBe(200);
    expect(response.body.ignored).toBe(true);
    expect(response.body.reason).toBe('already_paid');
  });

  it('resolves the organizer token after BEGIN when the webhook includes user_id', async () => {
    await db.query(
      `INSERT INTO billing_details (organization_id, mp_user_id, mp_access_token)
       SELECT organization_id, $2, $3
       FROM events_base
       WHERE id = $1
       ON CONFLICT (organization_id) DO UPDATE
       SET mp_user_id = EXCLUDED.mp_user_id,
           mp_access_token = EXCLUDED.mp_access_token`,
      [fixtures.paidEvent.id, testSellerId, testSellerToken]
    );

    mercadoPagoService.fetchPayment.mockResolvedValue({
      id: 'payment-with-user-id',
      collector_id: testSellerId,
      status: 'approved',
      external_reference: fixtures.pendingRegistration.id,
      transaction_amount: 1500,
      currency_id: 'ARS',
      metadata: { event_id: fixtures.paidEvent.id },
    });

    const response = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set(generateSignatureHeaders('payment-with-user-id'))
      .send({ data: { id: 'payment-with-user-id' }, user_id: testSellerId, type: 'payment' });

    expect(response.status).toBe(200);
    expect(mercadoPagoService.fetchPayment).toHaveBeenCalledWith('payment-with-user-id', testSellerToken);
  });

  it('does not credit a payment whose collector belongs to another seller', async () => {
    mercadoPagoService.fetchPayment.mockResolvedValue({
      id: 'payment-wrong-collector',
      collector_id: testSellerId,
      status: 'approved',
      collector_id: 'different-seller',
      external_reference: fixtures.pendingRegistration.id,
      transaction_amount: 1500,
      currency_id: 'ARS',
      metadata: { event_id: fixtures.paidEvent.id },
    });

    const response = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set(generateSignatureHeaders('payment-wrong-collector'))
      .send({ data: { id: 'payment-wrong-collector' }, user_id: testSellerId, type: 'payment' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('MERCADOPAGO_COLLECTOR_MISMATCH');
    const registration = await db.query(
      'SELECT payment_status, qr_code FROM registrations WHERE id = $1',
      [fixtures.pendingRegistration.id]
    );
    expect(registration.rows[0]).toEqual({ payment_status: 'pending', qr_code: null });
  });

  it('persists webhook receipts and ignores an identical delivery', async () => {
    mercadoPagoService.fetchPayment.mockResolvedValue({
      id: 'payment-duplicate',
      collector_id: testSellerId,
      status: 'approved',
      external_reference: fixtures.pendingRegistration.id,
      transaction_amount: 1500,
      currency_id: 'ARS',
      metadata: { event_id: fixtures.pendingRegistration.event_id },
    });

    const headers = generateSignatureHeaders('payment-duplicate');
    const first = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set(headers)
      .send({ data: { id: 'payment-duplicate' }, user_id: testSellerId, type: 'payment' });
    const second = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .set(headers)
      .send({ data: { id: 'payment-duplicate' }, user_id: testSellerId, type: 'payment' });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.reason).toBe('duplicate_webhook');
    expect(mercadoPagoService.fetchPayment).toHaveBeenCalledTimes(1);

    const receipt = await db.query(
      `SELECT processing_status, attempts FROM provider_webhook_receipts
       WHERE provider = 'mercadopago' AND provider_event_id = $1`,
      ['payment-duplicate']
    );
    expect(receipt.rows).toHaveLength(1);
    expect(receipt.rows[0].processing_status).toBe('processed');
  });

  it('allows only one concurrent delivery to execute payment effects', async () => {
    mercadoPagoService.fetchPayment.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return {
        id: 'payment-concurrent',
        collector_id: testSellerId,
        status: 'approved',
        external_reference: fixtures.pendingRegistration.id,
        transaction_amount: 1500,
        currency_id: 'ARS',
        metadata: { event_id: fixtures.pendingRegistration.event_id },
      };
    });

    const headers = generateSignatureHeaders('payment-concurrent');
    const responses = await Promise.all([
      request(app).post('/api/public/payments/mercadopago/webhook').set(headers).send({ data: { id: 'payment-concurrent' }, user_id: testSellerId, type: 'payment' }),
      request(app).post('/api/public/payments/mercadopago/webhook').set(headers).send({ data: { id: 'payment-concurrent' }, user_id: testSellerId, type: 'payment' }),
    ]);

    expect(responses.every((response) => response.status === 200)).toBe(true);
    expect(responses.filter((response) => response.body.reason === 'duplicate_webhook')).toHaveLength(1);
    expect(mercadoPagoService.fetchPayment).toHaveBeenCalledTimes(1);
  });
});
