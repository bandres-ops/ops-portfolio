import { describe, expect, it } from 'vitest';
import { estimateTicketPrice, PRICE_MODES, priceForTargetNet } from './ticketPricing';

describe('ticket price estimates', () => {
  it('matches the backend cent-level breakdown for each price mode', () => {
    expect(estimateTicketPrice({ baseAmount: 10000, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 }))
      .toEqual({ baseAmount: 10000, platformFee: 800, buyerTotal: 10000, mpCost: 439, mpVat: 92.19, organizerNet: 8668.81, costsExceedBuyerTotal: false });
    expect(estimateTicketPrice({ baseAmount: 10000, feePercent: 8, pricingMode: PRICE_MODES.BASE_PLUS_PLATFORM_FEE, mpRatePercent: 4.39 }))
      .toEqual({ baseAmount: 10000, platformFee: 800, buyerTotal: 10800, mpCost: 474.12, mpVat: 99.57, organizerNet: 9426.31, costsExceedBuyerTotal: false });
  });

  it('supports free tickets, inverse price targets, and nonnegative cent-rounded output', () => {
    expect(estimateTicketPrice({ baseAmount: 0, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 }).organizerNet).toBe(0);
    const price = priceForTargetNet({ targetNet: 10000, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 });
    expect(estimateTicketPrice({ baseAmount: price, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 }).organizerNet).toBeGreaterThanOrEqual(10000);
    expect(priceForTargetNet({ targetNet: -1, feePercent: 8, pricingMode: PRICE_MODES.FINAL, mpRatePercent: 4.39 })).toBe(0);
  });
});
