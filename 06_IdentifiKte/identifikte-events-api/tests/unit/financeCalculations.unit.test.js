import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  collapseCurrencyRows,
  buildFinanceReport,
  getOrganizationFeeBreakdown,
  periodKey,
} = require('../../src/services/finance/financeCalculations');
const { runFinanceScenario } = require('../helpers/financeHarness.cjs');

const input = (overrides = {}) => ({
  summaryResultRows: [],
  monthlyResultRows: [],
  dailyResultRows: [],
  addonTimelineRows: [],
  recentMovementRows: [],
  eventsResultRows: [],
  categoriesResultRows: [],
  projectedResultRows: [],
  ...overrides,
});

describe('pure financial calculations', () => {
  it('retains sub-cent precision until presentation instead of rounding each entry', () => {
    const rows = Object.freeze([
      Object.freeze({ currency: 'ars', amount: '0.005' }),
      Object.freeze({ currency: 'ARS', amount: '0.005' }),
    ]);
    expect(collapseCurrencyRows(rows, ['amount']).amount).toBe(0.01);
    expect(getOrganizationFeeBreakdown({ totalIncome: 10.05 }, 8).platformDeduction).toBeCloseTo(0.804, 12);
  });

  it('keeps mixed currencies separate and leaves the aggregate amount unavailable', () => {
    const result = collapseCurrencyRows(
      [
        { currency: 'USD', amount: 20 },
        { currency: 'ARS', amount: 100 },
      ],
      ['amount']
    );
    expect(result.amount).toBeNull();
    expect(result.currency).toBeNull();
    expect(result.totalsByCurrency).toEqual([
      { currency: 'ARS', amount: 100 },
      { currency: 'USD', amount: 20 },
    ]);
  });

  it('preserves zero defaults for empty amounts and counts', () => {
    expect(collapseCurrencyRows([{ amount: null, count: null }], ['amount'], ['count'])).toMatchObject({
      currency: 'ARS',
      amount: 0,
      count: 0,
    });
    expect(buildFinanceReport(input()).summary).toMatchObject({
      totalIncome: 0,
      ticketsPaid: 0,
      attendanceRate: null,
      projectedRevenue: 0,
    });
  });

  it('keeps unavailable mixed-currency fees null and computes each currency independently', () => {
    const summary = Object.freeze({
      totalIncome: null,
      totalsByCurrency: Object.freeze([
        Object.freeze({ currency: 'ARS', totalIncome: 100 }),
        Object.freeze({ currency: 'USD', totalIncome: 20 }),
      ]),
    });
    const result = getOrganizationFeeBreakdown(summary, 8);
    expect(result.platformDeduction).toBeNull();
    expect(result.organizerNetIncome).toBeNull();
    expect(result.deductionBuckets).toEqual([
      { currency: 'ARS', amount: 8 },
      { currency: 'USD', amount: 1.6 },
    ]);
  });

  it('preserves refund signs and clamps only negative fee percentages', () => {
    expect(getOrganizationFeeBreakdown({ totalIncome: -100 }, 8)).toMatchObject({
      platformDeduction: -8,
      organizerNetIncome: -92,
    });
    expect(getOrganizationFeeBreakdown({ totalIncome: 100 }, -8)).toMatchObject({
      platformDeduction: 0,
      organizerNetIncome: 100,
    });
    expect(getOrganizationFeeBreakdown({}, null).grossIncome).toBeNull();
  });

  it('keeps refund ledger movements negative without mutating source records', () => {
    const movement = Object.freeze({
      occurred_at: '2026-11-01',
      entry_type: 'refund',
      amount: '-25.25',
      currency: 'USD',
    });
    const report = buildFinanceReport(input({ recentMovementRows: Object.freeze([movement]) }));
    expect(report.recentMovements[0]).toMatchObject({ type: 'refund', amount: -25.25, currency: 'USD' });
  });

  it('projects fractional prices without premature rounding or currency conversion', () => {
    const report = buildFinanceReport(
      input({
        projectedResultRows: [
          Object.freeze({ event_id: 'a', currency: 'ARS', price: '0.335', capacity: 2 }),
          Object.freeze({ event_id: 'b', currency: 'USD', price: '10.005', capacity: 3 }),
        ],
      })
    );
    expect(report.summary.projectedRevenue).toBeNull();
    expect(report.summary.projectedTotalsByCurrency[0]).toEqual({ currency: 'ARS', amount: 0.67 });
    expect(report.summary.projectedTotalsByCurrency[1].amount).toBeCloseTo(30.015, 12);
  });

  it('uses UTC periods consistently and rejects invalid timestamps', () => {
    expect(periodKey('2026-11-01T00:30:00+03:00', 'day')).toBe('2026-10-31');
    expect(periodKey('invalid', 'month')).toBeNull();
  });
});

describe('finance service and HTTP contracts', () => {
  it.each([0, 2.25])('resolves the current override %s without rewriting historical commission amounts', async (currentFeePercent) => {
    const result = await runFinanceScenario('owner', { currentFeePercent });
    expect(result.error).toBeUndefined();
    expect(result.response.data.summary.feePercent).toBe(currentFeePercent);
    expect(result.response.data.summary.platformFees).toMatchObject({ amount: 8, rates: [8], complete: true });
    expect(result.trace).toContainEqual(['organizationBilling', 'org-1']);
    expect(result.trace).toContainEqual(['recordedFees', { eventId: null, organizationId: 'org-1' }]);
  });
  it.each(['event', 'owner', 'global', 'empty', 'event_mixed', 'owner_mixed', 'platform', 'platform_mixed'])(
    'builds %s using the repository boundary',
    async (scenario) => {
      const result = await runFinanceScenario(scenario);
      expect(result.error).toBeUndefined();
      expect(result.response).toBeDefined();
      expect(result.trace.length).toBeGreaterThan(0);
    }
  );

  it('preserves missing-job and access-control errors', async () => {
    expect((await runFinanceScenario('missing_job')).error).toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    expect((await runFinanceScenario('forbidden_job')).error).toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });

  it.each(['owner_export', 'owner_export_mixed', 'global_export', 'platform_export_mixed'])(
    'preserves the downloadable artifact contract for %s',
    async (scenario) => {
      const result = await runFinanceScenario(scenario);
      expect(result.error).toBeUndefined();
      expect(result.headers['Content-Disposition']).toMatch(/^attachment; filename=".+\.(xlsx|csv)"$/);
      if (scenario === 'global_export') {
        expect(result.headers['Content-Type']).toBe('text/csv; charset=utf-8');
        expect(result.response).toContain('ARS');
      } else {
        expect(result.headers['Content-Type']).toBe(
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        expect(result.response.length).toBeGreaterThan(0);
        expect(result.response[0].model.rows.length).toBeGreaterThan(0);
      }
    }
  );
});
