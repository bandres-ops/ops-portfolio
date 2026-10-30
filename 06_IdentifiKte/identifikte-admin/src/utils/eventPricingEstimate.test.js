import { describe, expect, it } from 'vitest';
import { estimateEventTotals, resolveTicketQuantities, quoteEventTicket, getEstimateMethod } from './eventPricingEstimate';
const ticket = { id: 'a', quantity: '', price: '25000', active: true };
const tariffCatalog = { vatPercent: 21, options: [{ id: '10-days', ratePercent: 4.39 }] };
describe('automatic event estimate', () => {
  it.each([0, 5, 8])('uses the organization commission %s without MP for transfers', (feePercent) => {
    const rows = resolveTicketQuantities([ticket], 200);
    const result = estimateEventTotals(rows, { feePercent, collectionMethod: 'manual_transfer', tariffCatalog });
    expect(result).toMatchObject({ count: 200, gross: 5000000, fee: 5000000 * feePercent / 100, processing: 0, net: 5000000 * (1 - feePercent / 100), netKnown: true });
  });
  it('includes processing and VAT only for direct payments', () => {
    const result = estimateEventTotals(resolveTicketQuantities([ticket], 200), { feePercent: 8, collectionMethod: 'mercadopago', tariffCatalog });
    expect(result).toMatchObject({ gross: 5000000, fee: 400000, processing: 265596, net: 4334404 });
  });
  it('tracks capacity until the quantity is explicitly entered', () => {
    expect(resolveTicketQuantities([ticket], 300)[0].quantity).toBe('300');
    expect(resolveTicketQuantities([{ ...ticket, quantity: '20' }], 300)[0].quantity).toBe('20');
    expect(resolveTicketQuantities([ticket, { ...ticket, id: 'b' }], 300)[0].quantity).toBe('');
  });
  it('sums available active tickets and excludes sold and inactive tickets', () => {
    const result = estimateEventTotals([{ ...ticket, quantity: '20', soldCount: 5 }, { ...ticket, quantity: '10', price: '10000' }, { ...ticket, quantity: '50', active: false }], { feePercent: 5 });
    expect(result).toMatchObject({ count: 25, gross: 475000, fee: 23750, net: 451250 });
  });
  it('never substitutes a zero commission for an unknown plan', () => {
    expect(estimateEventTotals([{ ...ticket, quantity: '1' }], {}).netKnown).toBe(false);
    expect(quoteEventTicket({ ...ticket, price: '1.001' }, { feePercent: 5 }).quote).toBeNull();
  });
  it('restores a saved estimate preference before inferring enabled payments', () => {
    expect(getEstimateMethod({ pricing_estimate_method: 'manual_transfer', payment_methods: { mercado_pago: { enabled: true } } })).toBe('manual_transfer');
    expect(getEstimateMethod({ payment_methods: { mercado_pago: { enabled: true } } })).toBe('mercadopago');
  });
});
