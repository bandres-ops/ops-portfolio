import { describe, expect, it } from 'vitest';
import { formatFinanceBuckets, formatFinanceAmount } from '../financeMoney';

describe('financial currency presentation contract', () => {
  it('formats mixed amounts as separate ARS and USD buckets without adding them', () => {
    const rows = formatFinanceBuckets([
      { currency: 'ARS', revenue: 100 },
      { currency: 'USD', revenue: 20 },
    ], 'revenue');
    expect(rows.map(({ currency, amount }) => ({ currency, amount }))).toEqual([
      { currency: 'ARS', amount: 100 },
      { currency: 'USD', amount: 20 },
    ]);
    expect(rows.map(({ label }) => label)).toHaveLength(2);
    expect(rows[0].label).toContain('100');
    expect(rows[1].label).toContain('20');
    expect(rows.some(({ label }) => label.includes('120'))).toBe(false);
  });

  it('presents unknown currency without relabeling or reformatting the amount', () => {
    expect(formatFinanceAmount(27.25, 'UNKNOWN')).toBe('27.25 · Moneda no registrada');
    expect(formatFinanceAmount(27.25, null)).toBe('27.25 · Moneda no registrada');
  });

  it('includes the ISO currency code, preserves negative and zero amounts, and handles missing values', () => {
    expect(formatFinanceAmount(1000, 'ARS', 0)).toContain('ARS');
    expect(formatFinanceAmount(20, 'USD', 2)).toContain('USD');
    expect(formatFinanceAmount(-5, 'EUR', 2)).toContain('EUR');
    expect(formatFinanceAmount(0, 'ARS', 2)).toContain('ARS');
    expect(formatFinanceAmount(null, 'USD')).toBe('— · USD');
    expect(formatFinanceAmount(null, null)).toBe('— · Moneda no registrada');
  });
});
