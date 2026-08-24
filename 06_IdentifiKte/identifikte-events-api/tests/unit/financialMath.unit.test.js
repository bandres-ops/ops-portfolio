const { describe, it, expect } = require('vitest');
const { normalizeAmount } = require('../../src/services/mercadoPagoService');

describe('Financial Math Tests (Identifikte Redesign)', () => {
  const calculateFees = (baseAmount, feePercent) => {
    const platformFeeAmount = baseAmount > 0 ? normalizeAmount((baseAmount * feePercent) / 100) : 0;
    const buyerTotal = normalizeAmount(baseAmount + platformFeeAmount);
    return { baseAmount, platformFeeAmount, buyerTotal };
  };

  it('calculates 8% fee correctly (Standard)', () => {
    const result = calculateFees(20000, 8);
    expect(result.baseAmount).toBe(20000);
    expect(result.platformFeeAmount).toBe(1600);
    expect(result.buyerTotal).toBe(21600);
  });

  it('calculates 5% fee correctly (Pro)', () => {
    const result = calculateFees(20000, 5);
    expect(result.baseAmount).toBe(20000);
    expect(result.platformFeeAmount).toBe(1000);
    expect(result.buyerTotal).toBe(21000);
  });

  it('calculates coupon 50% correctly (Applied on base first)', () => {
    const originalTicketPrice = 20000;
    const discount = originalTicketPrice * 0.50; // 50%
    const baseAmount = originalTicketPrice - discount; // 10000
    
    const result = calculateFees(baseAmount, 8); // 8% over 10000 = 800
    
    expect(result.baseAmount).toBe(10000);
    expect(result.platformFeeAmount).toBe(800);
    expect(result.buyerTotal).toBe(10800);
  });
  
  it('handles zero base amount (Free event)', () => {
    const result = calculateFees(0, 8);
    expect(result.baseAmount).toBe(0);
    expect(result.platformFeeAmount).toBe(0);
    expect(result.buyerTotal).toBe(0);
  });
});
