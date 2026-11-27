import { describe, expect, it } from 'vitest';
import { buildFinancialTimelineSeries } from '../financialTimelineSeries';
import { buildCurrencyTimelineSeries } from '../financialCurrencySeries';
import { deriveCollectionMetrics } from '../financialSummaryMetrics';
import { deriveRevenueProgress } from '../financialSummaryMetrics';

describe('financial chart calculation contracts', () => {
  it('retains sub-cent movements and does not mutate source records', () => {
    const sourceItems = Object.freeze([
      Object.freeze({ month: '2026-01-01', income: 0.005 }),
      Object.freeze({ month: '2026-02-01', income: 0.005 }),
    ]);
    const { data } = buildFinancialTimelineSeries({ sourceItems, period: 'all', isDaily: false });
    expect(data[0]['Saldo neto']).toBe(0.005);
    expect(data[1]['Saldo neto']).toBe(0.01);
  });

  it('uses the ledger, opening balance and refund signs when present', () => {
    const { data, hasAddons } = buildFinancialTimelineSeries({
      sourceItems: [
        {
          month: '2026-01-01',
          openingBalance: 10,
          ledgerEntryCount: 1,
          netMovement: 5,
          income: 500,
          addonsIncome: 0.335,
        },
        {
          month: '2026-02-01',
          ledgerEntryCount: 1,
          netMovement: -20,
          refundedAmount: 20,
          addonsIncome: 0.335,
        },
      ],
      period: '1',
      isDaily: false,
    });
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({ 'Saldo neto': -5, Movimiento: -20, Reembolsado: 20, Adicionales: 0.67 });
    expect(hasAddons).toBe(true);
  });

  it('keeps each currency independent, including missing periods and refunds', () => {
    const sourceItems = Object.freeze([
      Object.freeze({
        month: '2026-01-01',
        totalsByCurrency: [
          { currency: 'ARS', openingBalance: 10, netMovement: 100 },
          { currency: 'USD', openingBalance: 2, income: 20 },
        ],
      }),
      Object.freeze({
        month: '2026-02-01',
        totalsByCurrency: [{ currency: 'ARS', netMovement: -15, refundedAmount: 15 }],
      }),
    ]);
    const ars = buildCurrencyTimelineSeries({
      sourceItems,
      chartCurrency: 'ARS',
      period: 'all',
      isDaily: false,
    }).visible;
    const usd = buildCurrencyTimelineSeries({
      sourceItems,
      chartCurrency: 'USD',
      period: 'all',
      isDaily: false,
    }).visible;
    expect(ars.map((row) => row.balance)).toEqual([110, 95]);
    expect(ars[1].refunds).toBe(15);
    expect(usd.map((row) => row.balance)).toEqual([22, 22]);
    expect(usd[1].movement).toBe(0);
  });

  it('uses zero defaults for empty/null data and preserves unavailable projections', () => {
    expect(buildFinancialTimelineSeries({ sourceItems: [], period: 'all', isDaily: true })).toEqual({
      data: [],
      allZero: true,
      hasAddons: false,
    });
    expect(deriveCollectionMetrics({ report: null })).toMatchObject({ collectionBase: 0, collectionRate: 0 });
    expect(deriveRevenueProgress({ summary: { projectedRevenue: null, totalIncome: null } })).toEqual({
      projected: null,
      actual: null,
      projectionRate: 0,
    });
  });

  it('counts refunded registrations in collection percentages and preserves display rounding', () => {
    expect(
      deriveCollectionMetrics({
        report: { summary: { ticketsPaid: 1, ticketsPending: 1, ticketsRefunded: 1 } },
      })
    ).toMatchObject({ collectionBase: 3, collectionRate: 33.3 });
    expect(deriveRevenueProgress({ summary: { projectedRevenue: 3, totalIncome: 1 } })).toMatchObject({
      projectionRate: 33,
    });
  });
});
