import { afterEach, describe, expect, it, vi } from 'vitest';
const db = require('../../src/config/database');
const service = require('../../src/services/finance/commissionPaymentService');
const receipts = require('../../src/services/finance/commissionReceiptService');
const StorageFactory = require('../../src/services/storage/StorageFactory');
const actor = { id: 'superadmin', role: 'superadmin' };
const input = (extra = {}) => ({ amount: '40', currency: 'ARS', method: 'bank_transfer', reference: 'ref-1',
  paidAt: '2026-11-01T12:00:00Z', idempotencyKey: 'attempt-1', note: '', ...extra });
afterEach(() => vi.restoreAllMocks());

function setup() {
  const payments = [], history = [];
  const client = { query: vi.fn(async (sql, args = []) => {
    if (sql.includes('SELECT id,name FROM organizations')) return { rows: [{ id: 'org', name: 'A' }] };
    if (sql.includes('FROM resolved GROUP BY')) return { rows: [{ organization_id: 'org', currency: 'ARS',
      amount_minor: '10000', estimated_minor: '0', collected_minor: '0', estimated_count: 0, unknown_count: 0 }] };
    if (sql.includes('AS confirmed_minor')) return { rows: [{ organization_id: 'org', currency: 'ARS',
      confirmed_minor: payments.filter(p => p.status === 'confirmed').reduce((sum, p) => sum + BigInt(p.amount_minor), 0n).toString() }] };
    if (sql.startsWith('SELECT * FROM organization_commission_payments')) {
      return { rows: payments.filter(p => sql.includes('idempotency_key') ? p.idempotency_key === args[1] : p.id === args[0] && p.organization_id === args[1]) };
    }
    if (sql.startsWith('SELECT id FROM organization_commission_payments')) return { rows: payments.filter(p =>
      p.organization_id === args[0] && p.currency === args[1] && p.method === args[2] && p.reference.toLowerCase() === args[3].toLowerCase() && ['reported', 'confirmed'].includes(p.status)) };
    if (sql.includes('INSERT INTO organization_commission_payments')) {
      const row = { id: `pay-${payments.length + 1}`, organization_id: args[0], currency: args[1], amount_minor: args[2],
        method: args[3], reference: args[4], paid_at: args[5], note: args[6], created_by: args[7], idempotency_key: args[8], request_fingerprint: args[9], status: 'reported' };
      payments.push(row); return { rows: [row] };
    }
    if (sql.startsWith('UPDATE organization_commission_payments SET status')) {
      const row = payments.find(p => p.id === args[0]); Object.assign(row, { status: args[2], decision_reason: args[3] }); return { rows: [row] };
    }
    if (sql.includes('INSERT INTO stored_files')) return { rows: [{ id: 'file' }] };
    if (sql.includes('SET receipt_file_id')) payments.find(p => p.id === args[0]).receipt_file_id = args[2];
    if (sql.includes('INSERT INTO organization_commission_payment_history')) history.push(args[3]);
    return { rows: [] };
  }) };
  vi.spyOn(db, 'withGlobalTransaction').mockImplementation(async (_, callback) => callback(client));
  return { payments, history, client };
}
const report = (data = input()) => service.report({ organizationId: 'org', actor, input: data });
const decide = (id, action, extra = {}) => service.transition({ organizationId: 'org', id, actor, action, ...extra });

describe('organization-to-platform payments', () => {
  it('reuses a lost-response retry and never records it as collected automatically', async () => {
    const state = setup();
    const payment = await report();
    expect((await report()).id).toBe(payment.id);
    expect(state.payments).toHaveLength(1);
    expect(payment.status).toBe('reported');
    expect(payment.request_fingerprint).toBeUndefined();
    expect(state.history).toEqual(['reported']);
  });
  it('rejects conflicting idempotency reuse and a duplicate transfer reference', async () => {
    setup(); await report();
    await expect(report(input({ amount: '60' }))).rejects.toMatchObject({ code: 'COMMISSION_IDEMPOTENCY_CONFLICT' });
    await expect(report(input({ idempotencyKey: 'other' }))).rejects.toMatchObject({ code: 'COMMISSION_REFERENCE_DUPLICATE' });
  });
  it('requires a receipt, applies partial payments once and preserves reversal history', async () => {
    const state = setup(); const payment = await report();
    await expect(decide(payment.id, 'confirmed')).rejects.toMatchObject({ code: 'COMMISSION_RECEIPT_REQUIRED' });
    await receipts.attach({ organizationId: 'org', id: payment.id, actor,
      file: { storageKey: 'uploads/private.pdf', storageProvider: 'local', mimetype: 'application/pdf', size: 100, originalname: 'receipt.pdf' } });
    await decide(payment.id, 'confirmed'); await decide(payment.id, 'confirmed');
    expect(state.history).toEqual(['reported', 'receipt_attached', 'confirmed']);
    await decide(payment.id, 'reversed', { reason: 'Comprobante equivocado' });
    expect(state.payments).toHaveLength(1);
    expect(state.history.at(-1)).toBe('reversed');
    expect(state.client.query.mock.calls.some(([sql]) => /DELETE|UPDATE registrations|UPDATE participant/.test(sql))).toBe(false);
  });
  it('requires explicit consent for an advance or overpayment', async () => {
    const state = setup(); const payment = await report(input({ amount: '120' })); state.payments[0].receipt_file_id = 'file';
    await expect(decide(payment.id, 'confirmed')).rejects.toMatchObject({ code: 'COMMISSION_CREDIT_CONFIRMATION_REQUIRED' });
    expect((await decide(payment.id, 'confirmed', { allowCredit: true })).status).toBe('confirmed');
  });
  it('requires a reason for rejection and prevents confirming a rejected payment', async () => {
    setup(); const payment = await report();
    await expect(decide(payment.id, 'rejected')).rejects.toMatchObject({ code: 'COMMISSION_REASON_REQUIRED' });
    await decide(payment.id, 'rejected', { reason: 'El dinero no ingresó' });
    await expect(decide(payment.id, 'confirmed')).rejects.toMatchObject({ code: 'COMMISSION_STATE_CONFLICT' });
  });
  it('prohibits recording or confirming by owners/admins', async () => {
    const state = setup();
    expect(() => service.report({ organizationId: 'org', actor: { id: 'owner', role: 'owner' }, input: input() })).toThrow();
    expect(state.payments).toHaveLength(0);
  });
  it('does not attach a file from a different payment organization', async () => {
    setup(); const payment = await report();
    await expect(receipts.attach({ organizationId: 'other', id: payment.id, actor, file: {} }))
      .rejects.toMatchObject({ code: 'COMMISSION_PAYMENT_NOT_FOUND' });
  });
  it.each([true, false])('retains proof if the database shows persistence=%s or cannot settle its outcome', async found => {
    const remove = vi.fn(); vi.spyOn(StorageFactory, 'getInstance').mockReturnValue({ delete: remove });
    const read = vi.spyOn(db, 'withTenantTransaction');
    if (found) read.mockResolvedValue({ rows: [{ id: 'stored' }] }); else read.mockRejectedValue(new Error('commit outcome uncertain'));
    await receipts.discardUnattached('org', { storageKey: 'uploads/private.pdf', storageProvider: 'local' });
    expect(remove).not.toHaveBeenCalled();
  });
  it('cleans a failed upload only after proving it has no persisted metadata', async () => {
    const remove = vi.fn().mockResolvedValue(); vi.spyOn(StorageFactory, 'getInstance').mockReturnValue({ delete: remove });
    vi.spyOn(db, 'withTenantTransaction').mockResolvedValue({ rows: [] });
    const file = { storageKey: 'uploads/private.pdf', storageProvider: 'local', storageCreated: true };
    await receipts.discardUnattached('org', file);
    expect(remove).toHaveBeenCalledWith(file.storageKey);
    expect(file.storageCreated).toBe(false);
  });
});
