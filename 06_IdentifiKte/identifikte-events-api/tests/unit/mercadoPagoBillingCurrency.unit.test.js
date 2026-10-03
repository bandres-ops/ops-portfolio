import { afterEach, describe, expect, it, vi } from 'vitest';

const MercadoPagoBillingAdapter = require('../../src/services/billing/mercadoPagoAdapter');

afterEach(() => vi.unstubAllGlobals());

describe('Mercado Pago invoice currency contract', () => {
  it('sends the persisted invoice currency and amount to the mocked provider', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: 'mock-preference', init_point: 'https://mock.invalid/checkout' }) });
    vi.stubGlobal('fetch', fetchMock);
    const adapter = new MercadoPagoBillingAdapter();
    adapter._getAccessToken = async () => 'test-token-only';
    await adapter.createCheckout({ id: 'invoice-1', amount: '42.50', currency: 'ARS', description: 'test invoice' }, { payerEmail: 'buyer@example.test' });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).items[0]).toMatchObject({ unit_price: 42.5, currency_id: 'ARS' });
  });

  it('does not call provider when persisted currency is unknown', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const adapter = new MercadoPagoBillingAdapter();
    await expect(adapter.createCheckout({ id: 'legacy-1', amount: '42.50', currency: null }, {}))
      .rejects.toMatchObject({ code: 'INVOICE_CURRENCY_REQUIRED' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
