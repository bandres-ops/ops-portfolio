import crypto from 'node:crypto';
import request from 'supertest';
import { beforeAll, beforeEach, afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import './setup.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const app = require('../../src/app');
const db = require('./testDatabase');
const helpers = require('./helpers');
let invoice;
let organizationId;
const providerId = () => `test-provider-${invoice}`;
const snapshot = (status, amount = 1200) => ({
  id: providerId(), status, transaction_amount: amount, currency_id: 'ARS',
  date_last_updated: new Date().toISOString(),
  metadata: { is_saas_billing: true, invoice_id: invoice, organization_id: organizationId },
});
const notify = async (payment, endpoint = '/api/organization/billing/mercadopago/webhook') => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => payment }));
  const requestId = crypto.randomUUID();
  const ts = Math.floor(Date.now() / 1000);
  const signature = crypto.createHmac('sha256', process.env.MERCADOPAGO_WEBHOOK_SECRET)
    .update(`id:${providerId()};request-id:${requestId};ts:${ts};`).digest('hex');
  return request(app).post(endpoint)
    .set('x-request-id', requestId).set('x-signature', `ts=${ts},v1=${signature}`)
    .send({ id: requestId, type: 'payment', data: { id: providerId() } });
};

beforeAll(() => helpers.prepareDatabase());
beforeEach(async () => {
  await helpers.resetDatabase();
  const fixture = await helpers.seedBaseFixtures();
  organizationId = fixture.admin.organization_id;
  const result = await db.query(`INSERT INTO invoices(organization_id,amount,currency,status)
    VALUES($1,1200,'ARS','draft') RETURNING id`, [organizationId]);
  invoice = result.rows[0].id;
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => db.pool.end());

describe('signed SaaS webhook through the full HTTP and database boundary', () => {
  it('preserves legacy success response but rejects its mismatched amounts transactionally', async () => {
    const endpoint = '/api/public/saas/mercadopago/webhook';
    expect((await notify(snapshot('approved', 1), endpoint)).status).toBe(409);
    expect((await db.query('SELECT status FROM invoices WHERE id=$1', [invoice])).rows[0].status).toBe('draft');
    const approved = await notify(snapshot('approved'), endpoint);
    expect(approved.status).toBe(200);
    expect(approved.text).toBe('OK');
    expect((await notify(snapshot('approved'), endpoint)).status).toBe(200);
    expect((await db.query('SELECT id FROM payments WHERE invoice_id=$1', [invoice])).rows).toHaveLength(1);
  });
  it('accepts no panel session, updates pending once, and persists a refund without restoring paid', async () => {
    expect((await notify(snapshot('pending'))).status).toBe(200);
    expect((await notify(snapshot('approved'))).status).toBe(200);
    expect((await notify(snapshot('approved'))).status).toBe(200);
    const count = await db.query('SELECT count(*)::int AS count FROM payments WHERE invoice_id=$1', [invoice]);
    expect(count.rows[0].count).toBe(1);
    expect((await db.query('SELECT status FROM invoices WHERE id=$1', [invoice])).rows[0].status).toBe('paid');
    expect((await notify(snapshot('refunded'))).status).toBe(200);
    expect((await notify(snapshot('approved'))).status).toBe(200);
    expect((await db.query('SELECT status FROM invoices WHERE id=$1', [invoice])).rows[0].status).toBe('refunded');
  });

  it('rolls back mismatched amount before recording a payment or marking an invoice paid', async () => {
    const result = await notify(snapshot('approved', 1));
    expect(result.status).toBe(409);
    expect(result.body.error.code).toBe('SAAS_PAYMENT_AMOUNT_MISMATCH');
    expect((await db.query('SELECT status FROM invoices WHERE id=$1', [invoice])).rows[0].status).toBe('draft');
    expect((await db.query('SELECT id FROM payments WHERE invoice_id=$1', [invoice])).rows).toHaveLength(0);
  });

  it('serializes concurrent approved notifications for the same provider payment', async () => {
    const results = await Promise.all([notify(snapshot('approved')), notify(snapshot('approved'))]);
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect((await db.query('SELECT id FROM payments WHERE invoice_id=$1', [invoice])).rows).toHaveLength(1);
  });
});
