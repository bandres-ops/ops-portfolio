import { describe, expect, it } from 'vitest';
const {
  PRICE_MODES, calculateTicketPrice, estimateOrganizerNet, solveBasePriceForNet,
  resolveConfiguredTicket,
} = require('../../src/services/ticketPricing');

describe('ticket pricing', () => {
  it('keeps the checkout amount equal to final price and deducts the contracted marketplace fee from seller proceeds', () => {
    expect(calculateTicketPrice({ baseAmount: 10000, feePercent: 8, pricingMode: PRICE_MODES.FINAL })).toEqual({
      pricingMode: 'final_price', baseAmount: 10000, feePercent: 8,
      identifikteFeeAmount: 800, buyerTotal: 10000,
    });
    expect(estimateOrganizerNet({ baseAmount: 10000, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 }))
      .toMatchObject({ buyerTotal: 10000, mpProcessingEstimate: 439, mpVatEstimate: 92.19, organizerNetEstimate: 8668.81 });
  });

  it('adds only the contractual IdentifiKte fee in the base plus commission mode', () => {
    expect(estimateOrganizerNet({ baseAmount: 10000, feePercent: 8, pricingMode: PRICE_MODES.BASE_PLUS_PLATFORM_FEE, mpRatePercent: 4.39 }))
      .toMatchObject({ buyerTotal: 10800, identifikteFeeAmount: 800, mpProcessingEstimate: 474.12, mpVatEstimate: 99.57, organizerNetEstimate: 9426.31 });
  });

  it('uses cent rounding, supports free entries, and solves inverse prices without a negative result', () => {
    expect(calculateTicketPrice({ baseAmount: 15.25, feePercent: 8, pricingMode: PRICE_MODES.FINAL }).identifikteFeeAmount).toBe(1.22);
    expect(estimateOrganizerNet({ baseAmount: 0, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 }).organizerNetEstimate).toBe(0);
    const price = solveBasePriceForNet({ targetNet: 10000, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 });
    expect(estimateOrganizerNet({ baseAmount: price, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 }).organizerNetEstimate).toBeGreaterThanOrEqual(10000);
    expect(price).toBeGreaterThan(0);
    expect(solveBasePriceForNet({ targetNet: -1, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 })).toBe(0);
  });

  it('preserves historical pass-through behavior when an old event has no pricing mode', () => {
    expect(calculateTicketPrice({ baseAmount: 1000, feePercent: 8 }).buyerTotal).toBe(1080);
  });

  it('rejects a plan commission outside the contractual marketplace fee range', () => {
    expect(() => calculateTicketPrice({ baseAmount: 100, feePercent: 100.01, pricingMode: PRICE_MODES.FINAL }))
      .toThrowError(/comisión contractual/i);
  });

  it.each(['ARS', 'USD', 'EUR', 'MXN', 'CLP', 'COP'])('uses one currency minor-unit scale for checkout and marketplace fee in %s', (currency) => {
    const digits = ['CLP', 'COP'].includes(currency) ? 0 : 2;
    const price = digits === 0 ? 100 : 100.49;
    const included = calculateTicketPrice({ baseAmount: price, feePercent: 12.5, pricingMode: PRICE_MODES.FINAL, currency });
    const added = calculateTicketPrice({ baseAmount: price, feePercent: 12.5, pricingMode: PRICE_MODES.BASE_PLUS_PLATFORM_FEE, currency });
    expect(included.buyerTotal).toBe(price);
    expect(included.identifikteFeeAmount).toBe(digits === 0 ? 13 : 12.56);
    expect(added.buyerTotal).toBe(price + included.identifikteFeeAmount);
    expect(added.identifikteFeeAmount).toBe(included.identifikteFeeAmount);
  });

  it.each(['CLP', 'COP'])('rejects fractional %s inputs rather than silently rounding them', (currency) => {
    expect(() => calculateTicketPrice({ baseAmount: 100.49, feePercent: 8, pricingMode: PRICE_MODES.FINAL, currency }))
      .toThrowError(/más decimales/i);
  });

  it('rejects unknown checkout currencies and invalid numeric values', () => {
    expect(() => calculateTicketPrice({ baseAmount: 10, currency: 'JPY' })).toThrowError(/no está habilitada/i);
    expect(() => calculateTicketPrice({ baseAmount: Number.NaN, currency: 'ARS' })).toThrowError(/importe/i);
  });

  it('resolves configured tickets server-side and rejects a client supplied unknown type', () => {
    const tickets = [{ id: 't1', name: 'VIP', price: 20000, quantity: 5, pricing_mode: PRICE_MODES.FINAL, active: true }];
    expect(resolveConfiguredTicket(tickets, 'VIP')).toEqual(tickets[0]);
    expect(resolveConfiguredTicket([], 'VIP')).toBeNull();
    expect(() => resolveConfiguredTicket(tickets, 'VIP manipulated at $1')).toThrowError(/tipo de entrada/i);
    expect(() => resolveConfiguredTicket([{ ...tickets[0], active: false }], 'VIP')).toThrowError(/No hay tipos de entrada/);
  });
});
