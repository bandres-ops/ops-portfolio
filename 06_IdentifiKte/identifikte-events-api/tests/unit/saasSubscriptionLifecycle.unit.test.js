import { afterEach, describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const Adapter = require('../../src/services/billing/mercadoPagoAdapter');
const { cancelSubscription } = require('../../src/services/billing/subscriptionCancellation');
const { resolveTerms, applyInvoicePlan } = require('../../src/services/billing/subscriptionContract');
const { reverseSubscription } = require('../../src/repositories/saasSubscriptionReversal');
const { loadContext } = require('../../src/repositories/subscriptionCheckoutRepository');
const terms = { amount: '1200.00', currency: 'ARS', interval_count: 1, interval_type: 'months' };
const change = { ...terms, previous_plan_id: 'standard', target_plan_id: 'pro' };
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('SaaS subscription cancellation', () => {
  const setup = (overrides = {}) => {
    const row = { id: 'sub', organization_id: 'org', plan_id: 'pro', provider_subscription_id: 'mp-sub', ...overrides };
    const client = { query: vi.fn(async (sql) => ({ rows: sql.includes('SELECT * FROM subscriptions') ? [row] : [] })), release: vi.fn() };
    vi.spyOn(db.pool, 'connect').mockResolvedValue(client);
    const adapter = { cancelSubscription: vi.fn().mockResolvedValue(true), findSubscriptionByReference: vi.fn().mockResolvedValue(null) };
    return { client, adapter };
  };
  it('cancels the provider agreement, retains the paid period and commits confirmation', async () => {
    const { client, adapter } = setup();
    expect((await cancelSubscription('org', adapter)).cancel_at_period_end).toBe(true);
    expect(adapter.cancelSubscription).toHaveBeenCalledWith('mp-sub');
    const sql = client.query.mock.calls.map(([q]) => q).join('\n');
    expect(sql).toContain('provider_cancelled_at=NOW()');
    expect(sql).not.toContain("status='cancelled'");
    expect(client.query).toHaveBeenCalledWith('COMMIT');
  });
  it('rolls back and reports failure when provider confirmation fails', async () => {
    const { client, adapter } = setup();
    adapter.cancelSubscription.mockResolvedValue(false);
    await expect(cancelSubscription('org', adapter)).rejects.toMatchObject({ code: 'SUBSCRIPTION_CANCELLATION_FAILED' });
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(client.query.mock.calls.some(([sql]) => sql.includes('INSERT INTO subscription_history'))).toBe(false);
  });
  it('does not repeat cancellation or history for an already confirmed agreement', async () => {
    const { client, adapter } = setup({ provider_cancelled_at: '2026-11-27' });
    await cancelSubscription('org', adapter);
    expect(adapter.cancelSubscription).not.toHaveBeenCalled();
    expect(client.query.mock.calls.some(([sql]) => sql.includes('INSERT INTO subscription_history'))).toBe(false);
  });
  it('recovers a legacy agreement before cancellation', async () => {
    const { adapter } = setup({ provider_subscription_id: null });
    adapter.findSubscriptionByReference.mockResolvedValue({ id: 'recovered' });
    await cancelSubscription('org', adapter);
    expect(adapter.cancelSubscription).toHaveBeenCalledWith('recovered');
  });
});

describe('immutable contract terms and invoice-scoped upgrades', () => {
  it('requires an approved commercial contract for Enterprise even when its catalogue price is zero', async () => {
    const client = { query: vi.fn(async (sql) => ({ rows: sql.includes('SELECT * FROM plans')
      ? [{ id: 'enterprise', plan_code: 'enterprise', price: 0 }] : [] })) };
    await expect(loadContext(client, 'org', 'enterprise')).rejects.toMatchObject({ code: 'PLAN_CONTRACT_REQUIRED' });
    expect(client.query.mock.calls.every(([sql]) => sql.startsWith('SELECT'))).toBe(true);
  });
  it('keeps contracted amount despite catalogue changes without a provider request', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    expect(await resolveTerms({ contract_terms: terms, price: '9900' })).toEqual(terms);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('obtains historical terms from the verified agreement, never from today’s price', async () => {
    vi.spyOn(Adapter.prototype, 'getSubscription').mockResolvedValue({ id: 'mp-sub', external_reference: 'sub',
      auto_recurring: { transaction_amount: 450, currency_id: 'ARS', frequency: 3, frequency_type: 'months' } });
    expect(await resolveTerms({ id: 'sub', provider_subscription_id: 'mp-sub', price: 9900 }))
      .toEqual({ amount: '450', currency: 'ARS', interval_count: 3, interval_type: 'months' });
  });
  it('fails closed for a mismatched historical agreement', async () => {
    vi.spyOn(Adapter.prototype, 'getSubscription').mockResolvedValue({ id: 'mp-sub', external_reference: 'another-org' });
    await expect(resolveTerms({ id: 'sub', provider_subscription_id: 'mp-sub' }))
      .rejects.toMatchObject({ code: 'SUBSCRIPTION_CONTRACT_REVIEW' });
  });
  it('updates only the plan attached to the paid invoice and confirms provider amount', async () => {
    const update = vi.spyOn(Adapter.prototype, 'updateSubscriptionAmount').mockResolvedValue({});
    const client = { query: vi.fn(async (sql) => ({ rows: sql.includes('SELECT * FROM subscriptions')
      ? [{ id: 'sub', plan_id: 'standard', provider_subscription_id: 'mp-sub' }] : [] })) };
    await applyInvoicePlan(client, { id: 'invoice', subscription_id: 'sub', organization_id: 'org', plan_change: change });
    expect(update).toHaveBeenCalledWith('mp-sub', change);
    expect(client.query).toHaveBeenCalledWith(expect.stringContaining('UPDATE subscriptions SET plan_id'), ['pro', JSON.stringify(change), 'sub', 'org', 1, 'months']);
    expect(client.query.mock.calls.some(([sql]) => sql.includes('FROM subscription_history'))).toBe(false);
  });
  it('does not reapply an already applied invoice', async () => {
    const client = { query: vi.fn() };
    await applyInvoicePlan(client, { plan_change: { ...change, applied_at: '2026-11-27' } });
    expect(client.query).not.toHaveBeenCalled();
  });
  it('rejects a stale upgrade before provider or database writes', async () => {
    const update = vi.spyOn(Adapter.prototype, 'updateSubscriptionAmount');
    const client = { query: vi.fn().mockResolvedValue({ rows: [{ id: 'sub', plan_id: 'enterprise' }] }) };
    await expect(applyInvoicePlan(client, { plan_change: change })).rejects.toMatchObject({ code: 'SUBSCRIPTION_PLAN_CHANGE_CONFLICT' });
    expect(update).not.toHaveBeenCalled();
    expect(client.query).toHaveBeenCalledTimes(1);
  });
  it('does not apply a plan when the provider amount update fails', async () => {
    vi.spyOn(Adapter.prototype, 'updateSubscriptionAmount').mockRejectedValue(new Error('provider timeout'));
    const client = { query: vi.fn().mockResolvedValue({ rows: [{ id: 'sub', plan_id: 'standard', provider_subscription_id: 'mp-sub' }] }) };
    await expect(applyInvoicePlan(client, { plan_change: change })).rejects.toThrow('provider timeout');
    expect(client.query).toHaveBeenCalledTimes(1);
  });
});

describe('subscription reversals', () => {
  it.each(['refunded', 'charged_back'])('withdraws access for %s only for the paid period it granted', async (status) => {
    const client = { query: vi.fn() };
    await reverseSubscription(client, { id: 'inv', subscription_id: 'sub', organization_id: 'org', paid_at: '2026-11-27' },
      { status: 'paid', metadata: { subscription_renewal_applied: true } }, status);
    expect(client.query).toHaveBeenCalledWith(expect.stringContaining("status='past_due'"), ['sub', 'org', 'inv', '2026-11-27']);
    expect(client.query.mock.calls[0][0]).toContain("newer.status='paid'");
  });
  it('does not withdraw access for an unrelated failed second payment', async () => {
    const client = { query: vi.fn() };
    await reverseSubscription(client, { subscription_id: 'sub' }, { status: 'pending' }, 'refunded');
    expect(client.query).not.toHaveBeenCalled();
  });
});
