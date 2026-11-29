import { afterEach, describe, expect, it, vi } from 'vitest';

const { handlePayment } = require('../../src/controllers/saasWebhookController');
const payment = (overrides = {}) => ({
  id: 'provider-payment', status: 'approved', transaction_amount: 1200, currency_id: 'ARS',
  date_last_updated: '2026-11-26T12:00:00Z',
  metadata: { is_saas_billing: true, invoice_id: 'invoice-a', organization_id: 'org-a' },
  ...overrides,
});
const clientFor = (existing = null, invoiceOverrides = {}) => ({
  query: vi.fn(async (sql) => {
    if (sql.includes('FROM payments') && sql.includes('provider_payment_id')) return { rows: existing ? [existing] : [] };
    if (sql.includes('FROM invoices')) return { rows: [{ id: 'invoice-a', organization_id: 'org-a', amount: '1200.00', currency: 'ARS', status: existing?.status === 'paid' ? 'paid' : 'draft', ...invoiceOverrides }] };
    return { rows: [] };
  }),
});
const deliver = async (client, snapshot) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => snapshot }));
  await handlePayment(client, 'provider-payment');
};
afterEach(() => vi.unstubAllGlobals());
const writes = (client, table) => client.query.mock.calls.filter(([sql]) => new RegExp(`(?:INSERT INTO|UPDATE) ${table}\\b`).test(sql));

describe('SaaS payment integrity', () => {
  it('updates an existing pending payment to paid', async () => {
    const client = clientFor({ id: 'local-payment', invoice_id: 'invoice-a', organization_id: 'org-a', status: 'pending', metadata: {} });
    await deliver(client, payment());
    expect(writes(client, 'payments')).toHaveLength(1);
    expect(writes(client, 'invoices').some(([, args]) => args.includes('paid'))).toBe(true);
  });

  it.each([1, 1199.99, 1200.01, -1200, null, 'not-money', 1200.001])('rejects mismatched or invalid amount %s before writes', async (amount) => {
    const client = clientFor();
    await expect(deliver(client, payment({ transaction_amount: amount }))).rejects.toMatchObject({ code: 'SAAS_PAYMENT_AMOUNT_MISMATCH' });
    expect(writes(client, 'payments')).toHaveLength(0);
    expect(writes(client, 'invoices')).toHaveLength(0);
  });

  it('accepts an exact decimal representation without floating arithmetic', async () => {
    const client = clientFor(null, { amount: '0.30' });
    await deliver(client, payment({ transaction_amount: 0.3 }));
    expect(writes(client, 'payments')).toHaveLength(1);
  });

  it('ignores a repeated approval without writing or extending a subscription', async () => {
    const client = clientFor({ id: 'local-payment', invoice_id: 'invoice-a', organization_id: 'org-a', status: 'paid', metadata: {} });
    await deliver(client, payment());
    expect(writes(client, 'payments')).toHaveLength(0);
    expect(writes(client, 'subscriptions')).toHaveLength(0);
  });

  it('does not roll an approved payment back to pending', async () => {
    const client = clientFor({ id: 'local-payment', invoice_id: 'invoice-a', organization_id: 'org-a', status: 'paid', metadata: {} });
    await deliver(client, payment({ status: 'pending' }));
    expect(writes(client, 'payments')).toHaveLength(0);
  });

  it('records an authoritative refund once on the existing invoice', async () => {
    const client = clientFor({ id: 'local-payment', invoice_id: 'invoice-a', organization_id: 'org-a', status: 'paid', metadata: {} });
    await deliver(client, payment({ status: 'refunded' }));
    expect(writes(client, 'payments')).toHaveLength(1);
    expect(writes(client, 'invoices').some(([, args]) => args.includes('refunded'))).toBe(true);
    expect(client.query.mock.calls.some(([sql]) => sql.includes('INSERT INTO invoices'))).toBe(false);
  });

  it('rejects a payment linked to another invoice or organization', async () => {
    const client = clientFor({ id: 'local-payment', invoice_id: 'other-invoice', organization_id: 'other-org', status: 'pending', metadata: {} });
    await expect(deliver(client, payment())).rejects.toMatchObject({ code: 'SAAS_PAYMENT_REFERENCE_MISMATCH' });
    expect(writes(client, 'payments')).toHaveLength(0);
  });

  it('keeps one recurring invoice through pending, approved, duplicate and refund notifications', async () => {
    let savedPayment = null;
    let invoice = null;
    let created = 0;
    let extensions = 0;
    const client = { query: vi.fn(async (sql, args) => {
      if (sql.includes('FROM payments') && sql.includes('provider_payment_id=$1')) return { rows: savedPayment ? [savedPayment] : [] };
      if (sql.includes('FROM subscriptions')) return { rows: [{ id: 'sub-a', organization_id: 'org-a', contract_terms: { amount: '1200.00', currency: 'ARS', interval_count: 3, interval_type: 'months' }, interval_count: 3, interval_type: 'months' }] };
      if (sql.includes('INSERT INTO invoices')) {
        created += 1;
        invoice = { id: 'renewal-invoice', subscription_id: 'sub-a', organization_id: 'org-a', currency: 'ARS', amount: args[2], status: 'draft' };
        return { rows: [invoice] };
      }
      if (sql.includes('FROM invoices')) return { rows: invoice ? [invoice] : [] };
      if (sql.includes('INSERT INTO payments') || sql.includes('UPDATE payments SET amount')) {
        savedPayment = { id: 'local-payment', invoice_id: invoice.id, organization_id: 'org-a', status: args[3], metadata: JSON.parse(args[4]) };
      }
      if (sql.includes('current_period_end=')) {
        extensions += 1;
        expect(args.slice(1, 3)).toEqual([3, 'months']);
      }
      return { rows: [] };
    }) };
    const snapshot = (status) => payment({ status, metadata: {}, external_reference: 'sub-a' });
    await deliver(client, snapshot('pending'));
    await deliver(client, snapshot('approved'));
    await deliver(client, snapshot('approved'));
    await deliver(client, snapshot('refunded'));
    await deliver(client, snapshot('approved'));
    expect(created).toBe(1);
    expect(extensions).toBe(1);
    expect(savedPayment.status).toBe('refunded');
  });

  it('ignores an older provider snapshot', async () => {
    const client = clientFor({ id: 'local-payment', invoice_id: 'invoice-a', organization_id: 'org-a', status: 'pending', metadata: { provider_updated_at: '2026-11-27T12:00:00Z' } });
    await deliver(client, payment());
    expect(writes(client, 'payments')).toHaveLength(0);
  });

  it('rejects another currency and a missing expected amount', async () => {
    await expect(deliver(clientFor(), payment({ currency_id: 'USD' }))).rejects.toMatchObject({ code: 'SAAS_PAYMENT_CURRENCY_MISMATCH' });
    await expect(deliver(clientFor(null, { amount: null }), payment())).rejects.toMatchObject({ code: 'SAAS_PAYMENT_AMOUNT_MISMATCH' });
  });

  it.each(['rejected', 'cancelled', 'refunded'])('does not let a different %s payment undo a paid invoice', async (status) => {
    const client = clientFor(null, { status: 'paid' });
    await deliver(client, payment({ status }));
    expect(writes(client, 'payments')).toHaveLength(1);
    expect(writes(client, 'invoices')).toHaveLength(0);
  });
});
