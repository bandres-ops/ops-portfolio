import { afterEach, describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const Adapter = require('../../src/services/billing/mercadoPagoAdapter');
const { changePlan } = require('../../src/services/billing/subscriptionService');
const { reuseSubscriptionCheckout } = require('../../src/services/billing/subscriptionRenewal');
const plan = { id: 'pro', name: 'Pro', price: '1200.00' };
const expired = { id: 'old', organization_id: 'org', plan_id: 'pro', period_has_expired: true };

const setup = (subscription = expired) => {
  let pending = null;
  const query = vi.fn(async (sql, args) => {
    if (sql.includes('p.price as current_price')) return { rows: subscription ? [subscription] : [] };
    if (sql.includes('FROM plans')) return { rows: [plan] };
    if (sql.includes("status = 'pending_payment'")) return { rows: pending ? [pending] : [] };
    if (sql.includes('INSERT INTO subscriptions')) {
      pending = { id: 'new', plan_id: 'pro', status: args[4] };
      return { rows: [pending] };
    }
    if (sql.includes('AS payer_email')) return { rows: [{ payer_email: 'owner@example.test' }] };
    if (sql.includes('UPDATE subscriptions SET provider_subscription_id')) pending.provider_checkout_url = args[1];
    return { rows: [] };
  });
  vi.spyOn(db.pool, 'connect').mockResolvedValue({ query, release: vi.fn() });
  vi.spyOn(db, 'query').mockImplementation(query);
  const create = vi.spyOn(Adapter.prototype, 'createSubscriptionCheckout')
    .mockResolvedValue({ checkoutUrl: 'https://checkout.test/new', providerSubscriptionId: 'mp-new' });
  vi.spyOn(Adapter.prototype, 'findSubscriptionByReference').mockResolvedValue(null);
  return { query, create };
};
afterEach(() => vi.restoreAllMocks());

describe('expired same-plan renewal', () => {
  it('allows the same expired plan and reserves a single pending subscription before calling MP', async () => {
    const { query, create } = setup();
    const result = await changePlan('org', 'pro');
    expect(result.checkoutUrl).toBe('https://checkout.test/new');
    expect(create).toHaveBeenCalledTimes(1);
    expect(query.mock.calls.find(([sql]) => sql.includes('INSERT INTO subscriptions'))[1][4]).toBe('pending_payment');
    expect(query.mock.calls.some(([sql]) => sql.includes('UPDATE organizations'))).toBe(false);
    expect(query.mock.calls.findIndex(([sql]) => sql === 'COMMIT'))
      .toBeLessThan(query.mock.calls.findIndex(([sql]) => sql.includes('UPDATE subscriptions SET provider_subscription_id')));
    const retry = await changePlan('org', 'pro');
    expect(retry.reusedPendingSubscription).toBe(true);
    expect(create).toHaveBeenCalledTimes(1);
    expect(query.mock.calls.filter(([sql]) => sql.includes('INSERT INTO subscriptions'))).toHaveLength(1);
  });

  it('still rejects selecting the same plan inside its paid period', async () => {
    const { create } = setup({ ...expired, period_has_expired: false });
    await expect(changePlan('org', 'pro')).rejects.toMatchObject({ statusCode: 400 });
    expect(create).not.toHaveBeenCalled();
  });

  it('does not create another agreement after an uncertain provider error', async () => {
    const { create } = setup();
    create.mockRejectedValueOnce(new Error('connection lost'));
    await expect(changePlan('org', 'pro')).rejects.toThrow('connection lost');
    await expect(changePlan('org', 'pro')).rejects.toMatchObject({ code: 'SUBSCRIPTION_CHECKOUT_PENDING_REVIEW' });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('blocks a second request while the first provider call is in flight', async () => {
    const { create } = setup();
    let finish;
    const called = new Promise((resolve) => create.mockImplementationOnce(() => {
      resolve();
      return new Promise((done) => { finish = done; });
    }));
    const first = changePlan('org', 'pro');
    await called;
    await expect(changePlan('org', 'pro')).rejects.toMatchObject({ code: 'SUBSCRIPTION_CHECKOUT_PENDING_REVIEW' });
    finish({ checkoutUrl: 'https://checkout.test/new', providerSubscriptionId: 'mp-new' });
    await first;
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('reuses an existing checkout without new subscriptions or invoices', async () => {
    const { query, create } = setup({ ...expired, provider_checkout_url: 'https://checkout.test/existing' });
    expect((await changePlan('org', 'pro')).checkoutUrl).toBe('https://checkout.test/existing');
    expect(query.mock.calls.some(([sql]) => /INSERT INTO (subscriptions|invoices)/.test(sql))).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });

  it.each(['pending', 'authorized', 'paused'])('reuses a verified %s provider agreement', async (status) => {
    const adapter = { getSubscription: vi.fn().mockResolvedValue({ id: 'mp-old', external_reference: 'old', status, init_point: 'https://checkout.test/old' }) };
    expect((await reuseSubscriptionCheckout({ ...expired, provider_subscription_id: 'mp-old' }, plan, adapter)).checkoutUrl).toBe('https://checkout.test/old');
  });

  it('permits replacement only after a confirmed cancellation', async () => {
    const adapter = { getSubscription: vi.fn().mockResolvedValue({ id: 'mp-old', external_reference: 'old', status: 'cancelled' }) };
    expect(await reuseSubscriptionCheckout({ ...expired, provider_subscription_id: 'mp-old' }, plan, adapter)).toBeNull();
  });

  it('rejects ambiguous and mismatched agreements without creating another', async () => {
    const subscription = { ...expired, provider_subscription_id: 'mp-old' };
    await expect(reuseSubscriptionCheckout(subscription, plan, { getSubscription: async () => ({ id: 'mp-old', external_reference: 'old', status: 'authorized' }) }))
      .rejects.toMatchObject({ code: 'SUBSCRIPTION_CHECKOUT_PENDING_REVIEW' });
    await expect(reuseSubscriptionCheckout(subscription, plan, { getSubscription: async () => ({ id: 'mp-other', external_reference: 'old' }) }))
      .rejects.toMatchObject({ code: 'SAAS_PAYMENT_REFERENCE_MISMATCH' });
    await expect(reuseSubscriptionCheckout(subscription, plan, { getSubscription: async () => { throw new Error('provider offline'); } }))
      .rejects.toThrow('provider offline');
  });

  it('recovers a historical provider agreement whose ID was never saved', async () => {
    const { create } = setup();
    Adapter.prototype.findSubscriptionByReference.mockResolvedValue({ id: 'recovered', external_reference: 'old', status: 'pending', init_point: 'https://checkout.test/recovered' });
    expect((await changePlan('org', 'pro')).checkoutUrl).toBe('https://checkout.test/recovered');
    expect(create).not.toHaveBeenCalled();
  });

  it('does not create a new agreement if historical lookup cannot complete', async () => {
    const { create } = setup();
    Adapter.prototype.findSubscriptionByReference.mockRejectedValue(new Error('lookup incomplete'));
    await expect(changePlan('org', 'pro')).rejects.toThrow('lookup incomplete');
    expect(create).not.toHaveBeenCalled();
  });
});
