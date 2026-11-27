import { afterEach, describe, expect, it, vi } from 'vitest';
const Adapter = require('../../src/services/billing/mercadoPagoAdapter');
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const page = (results, total = results.length, offset = 0) => ({ ok: true, json: async () => ({ results, paging: { total, offset } }) });
const adapter = () => {
  const instance = new Adapter();
  vi.spyOn(instance, '_getAccessToken').mockResolvedValue('synthetic-test-token');
  return instance;
};
describe('historical subscription lookup', () => {
  it('uses an exact reference and ignores other organizations', async () => {
    const fetch = vi.fn().mockResolvedValue(page([{ id: 'other', external_reference: 'other', status: 'authorized' }, { id: 'matched', external_reference: 'local-sub', status: 'pending' }]));
    vi.stubGlobal('fetch', fetch);
    expect((await adapter().findSubscriptionByReference('local-sub')).id).toBe('matched');
    expect(fetch.mock.calls[0][1].method).toBeUndefined();
  });
  it('permits absence only after the complete result set was read', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(page([])));
    expect(await adapter().findSubscriptionByReference('missing')).toBeNull();
  });
  it.each([
    page([], 1),
    page(Array.from({ length: 100 }, (_, n) => ({ id: String(n), external_reference: 'other' })), 1000),
    page([{ id: 'a', external_reference: 'local-sub', status: 'authorized' }, { id: 'b', external_reference: 'local-sub', status: 'authorized' }]),
  ])('blocks incomplete or ambiguous provider results', async (response) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    await expect(adapter().findSubscriptionByReference('local-sub')).rejects.toMatchObject({ code: 'SUBSCRIPTION_CHECKOUT_PENDING_REVIEW' });
  });
  it('fails closed when the provider is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    await expect(adapter().findSubscriptionByReference('local-sub')).rejects.toMatchObject({ code: 'SAAS_PROVIDER_UNAVAILABLE' });
  });
});
