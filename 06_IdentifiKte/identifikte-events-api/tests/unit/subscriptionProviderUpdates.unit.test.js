import { afterEach, describe, expect, it, vi } from 'vitest';
const Adapter = require('../../src/services/billing/mercadoPagoAdapter');
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const adapter = () => {
  const instance = new Adapter();
  vi.spyOn(instance, '_getAccessToken').mockResolvedValue('synthetic-test-token');
  return instance;
};
const terms = { amount: '1200', currency: 'ARS', interval_count: 3, interval_type: 'months' };
const agreement = { id: 'mp-sub', auto_recurring: { transaction_amount: 1200, currency_id: 'ARS', frequency: 3, frequency_type: 'months' } };

describe('provider subscription update confirmations', () => {
  it('treats a previously cancelled agreement as successful without a second mutation', async () => {
    const instance = adapter();
    vi.spyOn(instance, 'getSubscription').mockResolvedValue({ id: 'mp-sub', status: 'cancelled' });
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    expect(await instance.cancelSubscription('mp-sub')).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('requires an explicit cancellation confirmation and a bounded provider request', async () => {
    const instance = adapter();
    vi.spyOn(instance, 'getSubscription').mockResolvedValue({ id: 'mp-sub', status: 'authorized' });
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: 'mp-sub', status: 'authorized' }) });
    vi.stubGlobal('fetch', fetch);
    expect(await instance.cancelSubscription('mp-sub')).toBe(false);
    expect(fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ status: 'cancelled' });
  });
  it('updates amount and interval without creating a payment or another agreement', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => agreement });
    vi.stubGlobal('fetch', fetch);
    expect(await adapter().updateSubscriptionAmount('mp-sub', terms)).toEqual(agreement);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1].method).toBe('PUT');
  });
  it('rejects an interval the provider did not apply', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true,
      json: async () => ({ ...agreement, auto_recurring: { ...agreement.auto_recurring, frequency: 1 } }) }));
    await expect(adapter().updateSubscriptionAmount('mp-sub', terms)).rejects.toMatchObject({ code: 'SUBSCRIPTION_CONTRACT_REVIEW' });
  });
});
