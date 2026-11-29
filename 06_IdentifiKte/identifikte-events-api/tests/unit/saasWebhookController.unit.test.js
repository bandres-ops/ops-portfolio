import { afterEach, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';

process.env.MERCADOPAGO_WEBHOOK_SECRET = 'test-saas-webhook-secret';

const db = require('../../src/config/database');
const { saasWebhook, handlePayment } = require('../../src/controllers/saasWebhookController');
const { saasMercadoPagoWebhook } = require('../../src/controllers/saasBillingController');

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const signedRequest = (body, requestId = 'saas-request-1') => {
  const timestamp = Math.floor(Date.now() / 1000);
  const manifest = `id:${body.data.id};request-id:${requestId};ts:${timestamp};`;
  const signature = crypto
    .createHmac('sha256', process.env.MERCADOPAGO_WEBHOOK_SECRET)
    .update(manifest)
    .digest('hex');

  return {
    body,
    query: {},
    headers: {
      'x-request-id': requestId,
      'x-signature': `ts=${timestamp},v1=${signature}`,
    },
  };
};

const response = () => ({
  statusCode: 200,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

const payment = {
  id: 'payment-saas-1',
  status: 'approved',
  transaction_amount: 1200,
  currency_id: 'ARS',
  external_reference: 'subscription-1',
};

const makeClient = ({ duplicate = false, paymentError = null } = {}) => {
  const receipt = { id: 'receipt-saas-1', processing_status: 'processing' };
  const queries = [];
  const client = {
    queries,
    query: vi.fn(async (sql) => {
      queries.push(String(sql));
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [] };
      if (String(sql).includes('INSERT INTO provider_webhook_receipts')) {
        return duplicate ? { rows: [] } : { rows: [receipt] };
      }
      if (String(sql).includes('FROM provider_webhook_receipts')) {
        return { rows: [{ ...receipt, processing_status: 'processed' }] };
      }
      if (String(sql).includes('SELECT id FROM payments')) return { rows: [] };
      if (String(sql).includes('FROM subscriptions')) return { rows: [{ id: 'subscription-1', organization_id: 'org-saas-1', contract_terms: { amount: '1200.00', currency: 'ARS', interval_count: 1, interval_type: 'months' }, interval_count: 1, interval_type: 'months' }] };
      if (String(sql).includes('INSERT INTO invoices')) return { rows: [{ id: 'invoice-saas-1', subscription_id: 'subscription-1', organization_id: 'org-saas-1', amount: '1200.00', currency: 'ARS', status: 'draft' }] };
      if (String(sql).includes('INSERT INTO payments')) return { rows: [] };
      return { rows: [] };
    }),
    release: vi.fn(),
  };

  if (paymentError) {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(paymentError));
  } else {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => payment,
    }));
  }

  return client;
};

describe('SaaS Mercado Pago webhook', () => {
  it('keeps the legacy successful text response and shares atomic receipt processing', async () => {
    const client = makeClient();
    vi.spyOn(db.pool, 'connect').mockResolvedValue(client);
    const res = { ...response(), send: vi.fn() };
    const next = vi.fn();
    await saasMercadoPagoWebhook(signedRequest({ id: 'legacy-1', type: 'payment', data: { id: payment.id } }), res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.send).toHaveBeenCalledWith('OK');
    expect(client.queries).toContain('COMMIT');
  });

  it('does not acknowledge a legacy transient error as success', async () => {
    const client = makeClient({ paymentError: new Error('provider unavailable') });
    vi.spyOn(db.pool, 'connect').mockResolvedValue(client);
    vi.spyOn(db, 'withPublicTransaction').mockImplementation(async (fn) => fn({ query: vi.fn() }));
    const res = { ...response(), send: vi.fn() };
    const next = vi.fn();
    await saasMercadoPagoWebhook(signedRequest({ id: 'legacy-2', type: 'payment', data: { id: payment.id } }), res, next);
    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(res.send).not.toHaveBeenCalled();
    expect(client.queries).toContain('ROLLBACK');
  });

  it('rejects an invalid legacy signature before any transaction', async () => {
    const connect = vi.spyOn(db.pool, 'connect');
    const req = signedRequest({ type: 'payment', data: { id: payment.id } });
    req.headers['x-signature'] = 'ts=1,v1=invalid';
    const res = response();
    await saasMercadoPagoWebhook(req, res, vi.fn());
    expect(res.statusCode).toBe(403);
    expect(connect).not.toHaveBeenCalled();
  });
  it('does not activate or extend a plan from preapproval authorization alone', async () => {
    const client = makeClient();
    vi.spyOn(db.pool, 'connect').mockResolvedValue(client);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({
      id: 'mp-preapproval', external_reference: 'subscription-1', status: 'authorized',
    }) }));
    const res = response();
    const next = vi.fn();
    await saasWebhook(signedRequest({ id: 'authorization-only', type: 'subscription_preapproval', data: { id: 'mp-preapproval' } }), res, next);
    expect(next).not.toHaveBeenCalled();
    expect(client.queries).toContain('COMMIT');
    expect(client.queries.some((sql) => /status\s*=\s*'active'|current_period_end\s*=|UPDATE organizations/.test(sql))).toBe(false);
  });
  it('confirms an explicitly remediated ARS invoice with the provider ARS currency', async () => {
    const queries = [];
    const client = { query: vi.fn(async (sql) => {
      queries.push(String(sql));
      if (String(sql).includes('SELECT id FROM payments')) return { rows: [] };
      if (String(sql).includes('FROM invoices WHERE')) return { rows: [{ id: 'invoice-remediated', organization_id: 'org-saas-1', amount: '1200.00', currency: 'ARS', status: 'pending' }] };
      if (String(sql).includes('SELECT id FROM payments') && String(sql).includes('invoice_id')) return { rows: [] };
      return { rows: [] };
    }) };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({
      ...payment,
      currency_id: 'ARS',
      metadata: { is_saas_billing: true, invoice_id: 'invoice-remediated', organization_id: 'org-saas-1' },
    }) }));

    await handlePayment(client, payment.id);

    const paymentWrite = client.query.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO payments'));
    expect(paymentWrite[1]).toContain('ARS');
    const invoiceWrite = client.query.mock.calls.find(([sql]) => String(sql).includes('UPDATE invoices SET status'));
    expect(invoiceWrite[1]).toContain('paid');
  });

  it('rejects provider currency that differs from the remediated invoice before recording payment', async () => {
    const client = { query: vi.fn(async (sql) => {
      if (String(sql).includes('SELECT id FROM payments')) return { rows: [] };
      if (String(sql).includes('FROM invoices WHERE')) return { rows: [{ id: 'invoice-remediated', organization_id: 'org-saas-1', currency: 'ARS', status: 'pending' }] };
      return { rows: [] };
    }) };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({
      ...payment,
      currency_id: 'USD',
      metadata: { is_saas_billing: true, invoice_id: 'invoice-remediated', organization_id: 'org-saas-1' },
    }) }));

    await expect(handlePayment(client, payment.id)).rejects.toMatchObject({ code: 'SAAS_PAYMENT_CURRENCY_MISMATCH' });
    expect(client.query.mock.calls.some(([sql]) => String(sql).includes('INSERT INTO payments') || String(sql).includes('UPDATE invoices'))).toBe(false);
  });

  it('claims, processes, finalizes the receipt and returns 2xx atomically', async () => {
    const client = makeClient();
    vi.spyOn(db.pool, 'connect').mockResolvedValue(client);
    const res = response();
    const next = vi.fn();

    await saasWebhook(signedRequest({ id: 'notification-saas-1', type: 'payment', data: { id: payment.id } }), res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ success: true });
    expect(client.queries.some((sql) => sql.includes('UPDATE provider_webhook_receipts'))).toBe(true);
    expect(client.queries.indexOf('COMMIT')).toBeGreaterThan(client.queries.findIndex((sql) => sql.includes('UPDATE provider_webhook_receipts')));
  });

  it('returns 2xx for a duplicate without fetching or applying effects again', async () => {
    const client = makeClient({ duplicate: true });
    vi.spyOn(db.pool, 'connect').mockResolvedValue(client);
    const fetchMock = globalThis.fetch;
    const res = response();
    const next = vi.fn();

    await saasWebhook(signedRequest({ id: 'notification-saas-1', type: 'payment', data: { id: payment.id } }), res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(200);
    expect(res.body.reason).toBe('duplicate_webhook');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(client.queries).toContain('ROLLBACK');
    expect(client.queries).not.toContain('COMMIT');
  });

  it('marks processing failure and does not return false success', async () => {
    const client = makeClient({ paymentError: new Error('temporary provider failure') });
    const finishClient = { query: vi.fn().mockResolvedValue({ rows: [] }) };
    vi.spyOn(db.pool, 'connect').mockResolvedValue(client);
    vi.spyOn(db, 'withPublicTransaction').mockImplementation(async (callback) => callback(finishClient));
    const res = response();
    const next = vi.fn();

    await saasWebhook(signedRequest({ id: 'notification-saas-2', type: 'payment', data: { id: payment.id } }), res, next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(res.body).toBeUndefined();
    expect(client.queries).toContain('ROLLBACK');
    expect(finishClient.query).toHaveBeenCalledWith(
      expect.stringContaining('processing_status = $2'),
      ['receipt-saas-1', 'failed', 'temporary provider failure']
    );
  });

  it('rejects an invalid signature before opening a database transaction', async () => {
    const connect = vi.spyOn(db.pool, 'connect');
    const req = signedRequest({ id: 'notification-saas-3', type: 'payment', data: { id: payment.id } });
    req.headers['x-signature'] = 'ts=1,v1=invalid';
    const res = response();

    await saasWebhook(req, res, vi.fn());

    expect(res.statusCode).toBe(403);
    expect(connect).not.toHaveBeenCalled();
  });
});
