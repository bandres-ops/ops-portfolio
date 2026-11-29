import { describe, expect, it } from 'vitest';
const { toMinor } = require('../../src/services/finance/commissionMoney');
const { buildCommissionAccounts } = require('../../src/services/finance/commissionAccountCalculations');
const { addManualCommissionReport } = require('../../src/services/finance/manualCommissionCalculations');
const { buildPlatformCommissions } = require('../../src/services/finance/platformCommissions');
const schema = require('../../src/validation/commissionPaymentSchemas');
const { addPlatformCommissionsSheet } = require('../../src/services/finance/addPlatformCommissionsSheet');
const ExcelJS = require('exceljs');
const fee = (amount, extra = {}) => ({ organization_id: 'org', organization_name: 'A', currency: 'ARS', month: '2026-11-01',
  amount_minor: String(amount), estimated_minor: '0', collected_minor: '0', unknown_count: 0, estimated_count: 0, ...extra });

describe('commission money and balances', () => {
  it.each(['0', '-1', 'NaN', 'Infinity', '1e3', '0.001', '90071992547409.92'])('rejects invalid amount %s', value => {
    expect(() => toMinor(value, 'ARS')).toThrow();
  });
  it('uses exact decimal minor units', () => {
    expect(toMinor('0.10', 'ARS') + toMinor('0.20', 'ARS')).toBe(30n);
    expect(toMinor('90071992547409.91', 'ARS')).toBe(9007199254740991n);
  });
  it.each(['COP', 'CLP'])('rejects fractional %s amounts independently of Intl', currency => {
    expect(() => toMinor('100.01', currency)).toThrow();
    expect(toMinor('100', currency)).toBe(10000n);
  });
  it('does not deduct reported payments and does deduct partial confirmed payments', () => {
    const [account] = buildCommissionAccounts([fee(10000)], [{ organization_id: 'org', currency: 'ARS', confirmed_minor: '4000', reported_minor: '3000' }]);
    expect(account).toMatchObject({ recorded: 100, collectedManual: 40, due: 60, reported: 30, credit: 0 });
  });
  it('keeps historical estimates separate from the recorded debt', () => {
    const [account] = buildCommissionAccounts([fee(15000, { estimated_minor: '5000', estimated_count: 2 })], []);
    expect(account).toMatchObject({ recorded: 100, estimated: 50, due: 100 });
  });
  it('preserves currency and organization isolation, including credits', () => {
    const result = buildCommissionAccounts([fee(10000), fee(2000, { currency: 'USD' }), fee(8000, { organization_id: 'other' })],
      [{ organization_id: 'org', currency: 'ARS', confirmed_minor: '12000' }]);
    expect(result[0]).toMatchObject({ due: 0, credit: 20 });
    expect(result.find(row => row.currency === 'USD').due).toBe(20);
    expect(result.find(row => row.organizationId === 'other').due).toBe(80);
  });
  it('does not silently show zero for sums beyond safe numeric display', () => {
    expect(buildCommissionAccounts([fee('9007199254740991'), fee('9007199254740991')], [])[0].due).toBeNull();
  });
  it('adds manual confirmed collections without floating-point additions or replacing period earnings', () => {
    const fees = [fee(10, { collected_minor: '10' })];
    const report = buildPlatformCommissions(fees, '2026-11-01');
    const result = addManualCommissionReport(report, { periodStart: '2026-11-01', accounts: [],
      rows: [{ organization_id: 'org', currency: 'ARS', current_minor: '20', previous_minor: '0' }] }, fees);
    expect(result.collected.current).toBe(0.3);
    expect(result.earned.current).toBe(0.1);
  });
  it('keeps all-time balances distinct from the report period', () => {
    const fees = [fee(5000)];
    const report = addManualCommissionReport(buildPlatformCommissions(fees, '2026-11-01'), {
      periodStart: '2026-11-01', accounts: [{ organizationId: 'org', currency: 'ARS', dueMinor: '9000', creditMinor: '0' }], rows: [],
    }, fees);
    expect(report.accountReceivable.current).toBe(90);
    expect(report.earned.current).toBe(50);
  });
  it('rejects arbitrary organization parameters on the organization endpoint', () => {
    expect(() => schema.ownQuery.parse({ organizationId: '00000000-0000-4000-8000-000000000001' })).toThrow();
  });
  it('exports the reconciled manual payment and accumulated outstanding balance', () => {
    const fees = [fee(10000)];
    const commissions = addManualCommissionReport(buildPlatformCommissions(fees, '2026-11-01'), {
      periodStart: '2026-11-01', accounts: [{ organizationId: 'org', currency: 'ARS', dueMinor: '6000', creditMinor: '0' }],
      rows: [{ organization_id: 'org', currency: 'ARS', current_minor: '4000', previous_minor: '0' }],
    }, fees);
    const workbook = new ExcelJS.Workbook();
    addPlatformCommissionsSheet({ workbook, report: { commissions } });
    const sheet = workbook.getWorksheet('Comisiones todos los medios');
    expect(sheet.getCell('C4').value).toBe(100);
    expect(sheet.getCell('D4').value).toBe(40);
    expect(sheet.getCell('E4').value).toBe(60);
  });
});
