import { afterAll, describe, expect, it, vi } from 'vitest';
vi.stubEnv('PAYMENTS_ENABLED', 'true');
afterAll(() => vi.unstubAllEnvs());
const { quoteCheckoutPayment } = require('../../src/services/checkout/quoteCheckoutPayment');

const quote = async (rate, token = null) => {
  const data = {};
  const client = { query: vi.fn().mockResolvedValue({ rows: [{
    base_plan_code: 'pro', base_limits: { marketplace_fee_percent: rate, allows_free_events: true },
  }] }) };
  const result = await quoteCheckoutPayment({ event: { id: 'event', organization_id: 'org', settings: { allow_offline_payments: true } },
    client, baseAmount: 1000, orgQuery: { rows: [{ mp_access_token: token }] }, selectedTicket: { pricing_mode: 'base_plus_platform_fee' },
    orgCurrency: 'ARS', additionalData: data, coreValues: {} });
  return { result, data };
};
describe('offline sales commission policy', () => {
  it('accrues the plan commission without increasing the participant transfer amount', async () => {
    const { result, data } = await quote(5);
    expect(result).toMatchObject({ buyerTotal: 1000, platformFeeAmount: 50, paymentProvider: 'manual', feePercent: 5 });
    expect(data.organization_commission_snapshot).toMatchObject({ collection: 'organization_receivable', fee_percent: 5, amount: 50 });
    expect(data.ticket_pricing_snapshot.applied_fee_percent).toBe(5);
  });
  it('preserves Mercado Pago buyer pricing and marketplace collection semantics', async () => {
    const { result, data } = await quote(5, 'synthetic-seller-token');
    expect(result).toMatchObject({ buyerTotal: 1050, platformFeeAmount: 50, paymentProvider: 'mercadopago' });
    expect(data.organization_commission_snapshot.collection).toBe('marketplace_requested');
  });
  it('respects a contractual zero rate and blocks an unconfigured rate', async () => {
    expect((await quote(0)).result).toMatchObject({ buyerTotal: 1000, platformFeeAmount: 0, feePercent: 0 });
    await expect(quote(null)).rejects.toMatchObject({ code: 'PLATFORM_FEE_NOT_CONFIGURED' });
  });
});
