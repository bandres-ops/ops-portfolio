import { describe, expect, it } from 'vitest';
import { estimateTicketPrice, PRICE_MODES, priceForTargetNet } from './ticketPricing';

describe('ticket price estimates', () => {
  it('matches the backend cent-level breakdown for each price mode', () => {
    expect(estimateTicketPrice({ baseAmount: 10000, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 }))
      .toEqual({ baseAmount: 10000, addonAmount: 0, discountAmount: 0, chargeableAmount: 10000, platformFee: 800, buyerTotal: 10000, mpCost: 439, mpVat: 92.19, organizerNet: 8668.81, vatKnown: true, costsExceedBuyerTotal: false });
    expect(estimateTicketPrice({ baseAmount: 10000, feePercent: 8, pricingMode: PRICE_MODES.BASE_PLUS_PLATFORM_FEE, mpRatePercent: 4.39 }))
      .toEqual({ baseAmount: 10000, addonAmount: 0, discountAmount: 0, chargeableAmount: 10000, platformFee: 800, buyerTotal: 10800, mpCost: 474.12, mpVat: 99.57, organizerNet: 9426.31, vatKnown: true, costsExceedBuyerTotal: false });
  });

  it('supports free tickets, inverse price targets, and nonnegative cent-rounded output', () => {
    expect(estimateTicketPrice({ baseAmount: 0, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 }).organizerNet).toBe(0);
    const price = priceForTargetNet({ targetNet: 10000, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 });
    expect(estimateTicketPrice({ baseAmount: price, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 }).organizerNet).toBeGreaterThanOrEqual(10000);
    expect(priceForTargetNet({ targetNet: -1, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 })).toBe(0);
  });

  it('applies add-ons and discounts once, including non-two-decimal currencies', () => {
    const quote = estimateTicketPrice({ baseAmount: 100, addonAmount: 20, discountAmount: 10, currency: 'USD', feePercent: 0, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 0, vatPercent: 0 });
    expect(quote.buyerTotal).toBe(110);
    expect(quote.chargeableAmount).toBe(110);
    const zeroDecimalCurrency = estimateTicketPrice({ baseAmount: 1000, currency: 'CLP', feePercent: 0, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 0, vatPercent: 0 });
    expect(zeroDecimalCurrency.buyerTotal).toBe(1000);
  });

  it.each(['ARS', 'USD', 'EUR', 'MXN', 'CLP', 'COP'])('matches checkout rounding for %s', (currency) => {
    const digits = ['CLP', 'COP'].includes(currency) ? 0 : 2;
    const price = digits === 0 ? 100 : 100.49;
    const quote = estimateTicketPrice({
      baseAmount: price, addonAmount: digits === 0 ? 20 : 20.25, discountAmount: digits === 0 ? 5 : 5.12,
      currency, feePercent: 12.5, pricingMode: PRICE_MODES.BASE_PLUS_PLATFORM_FEE, mpRatePercent: 0, vatPercent: 0,
    });
    const baseMinor = digits === 0 ? 115 : 11562;
    const expectedBase = digits === 0 ? 115 : 115.62;
    const expectedFee = Math.round(baseMinor * 0.125) / (10 ** digits);
    expect(quote.chargeableAmount).toBe(expectedBase);
    expect(quote.platformFee).toBe(expectedFee);
    expect(quote.buyerTotal).toBe(expectedBase + expectedFee);
  });

  it.each(['CLP', 'COP'])('does not silently round fractional %s input', (currency) => {
    expect(() => estimateTicketPrice({ baseAmount: 100.49, currency, feePercent: 0, pricingMode: PRICE_MODES.FINAL }))
      .toThrowError(/más decimales/i);
  });

  it('keeps net unavailable when the VAT reference is unknown', () => {
    const quote = estimateTicketPrice({ baseAmount: 100, feePercent: 0, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 0, vatPercent: null });
    expect(quote.mpVat).toBeNull();
    expect(quote.organizerNet).toBeNull();
  });
});
