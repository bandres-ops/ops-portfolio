import { describe, expect, it } from 'vitest';
const { buildRecordedFees } = require('../../src/services/finance/recordedFees');
const { getOrganizationFeeBreakdown } = require('../../src/services/finance/financeCalculations');
const { buildOrganizationFinanceWorkbook } = require('../../src/services/FinanceExportService');

const rows = [
  { currency: 'ARS', fee_percent: '5', amount_minor: '50000', unknown_count: 0 },
  { currency: 'ARS', fee_percent: '8', amount_minor: '80000', unknown_count: 0 },
];
describe('recorded IdentifiKte commissions', () => {
  it('keeps historical rates and amounts instead of applying the current plan to all revenue', () => {
    const platformFees = buildRecordedFees(rows);
    const summary = { totalIncome: 20000, platformFees, totalsByCurrency: [{ currency: 'ARS', totalIncome: 20000 }] };
    expect(platformFees).toMatchObject({ amount: 1300, rates: [5, 8], complete: true });
    expect(getOrganizationFeeBreakdown(summary, 2)).toMatchObject({ platformDeduction: 1300, organizerNetIncome: 18700, effectiveFeePercent: null });
  });
  it('adds exact minor units and preserves zero overrides', () => {
    expect(buildRecordedFees([{ currency: 'ARS', fee_percent: '0', amount_minor: '0', unknown_count: 0 }])).toMatchObject({ amount: 0, rates: [0] });
    expect(buildRecordedFees([1, 2].map((n) => ({ currency: 'ARS', fee_percent: '5', amount_minor: String(n), unknown_count: 0 })))).toMatchObject({ amount: 0.03 });
  });
  it('never sums currencies or replaces unknown historical amounts with zero', () => {
    const fees = buildRecordedFees([...rows, { currency: 'USD', fee_percent: null, amount_minor: '250', unknown_count: 1 }]);
    expect(fees).toMatchObject({ amount: null, complete: false, unknownRate: true });
    expect(fees.totalsByCurrency).toEqual([{ currency: 'ARS', amount: 1300, unknownCount: 0, estimatedCount: 0, collected: 0 }, { currency: 'USD', amount: null, unknownCount: 1, estimatedCount: 0, collected: 0 }]);
  });
  it('exports the same recorded amount despite a different current plan percentage', async () => {
    const report = { summary: { totalIncome: 20000, platformFees: buildRecordedFees(rows), totalsByCurrency: [{ currency: 'ARS', totalIncome: 20000 }] }, monthly: [], events: [], ticketCategories: [] };
    const workbook = await buildOrganizationFinanceWorkbook(report, { currency: 'ARS', feePercent: 2 });
    const sheet = workbook.getWorksheet('Reporte financiero');
    expect(sheet.getCell('C9').value).toBe(1300);
    expect(sheet.getCell('E9').value).toBe(18700);
    expect(sheet.getCell('C8').value).toContain('porcentajes registrados');
  });
});
