import { describe, expect, it } from 'vitest';
const { buildPlatformCommissions, commissionMetric } = require('../../src/services/finance/platformCommissions');
const { quoteOrganizationCommission, quoteRegistrationCommission } = require('../../src/services/billing/organizationCommission');
const { addPlatformCommissionsSheet } = require('../../src/services/finance/addPlatformCommissionsSheet');
const ExcelJS = require('exceljs');
const row = (source, amount, extra = {}) => ({ currency: 'ARS', organization_id: 'org-a', organization_name: 'A',
  month: '2026-11-01', source, fee_percent: 5, amount_minor: String(amount), unknown_count: 0, collected_minor: '0', estimated_count: 0, ...extra });

describe('platform commissions from every paid-sale source', () => {
  it('includes manual, transfer and provider commissions while separating cash collected from receivables', () => {
    const result = buildPlatformCommissions([
      row('manual', 5000), row('bank_transfer', 8000), row('provider', 5000, { collected_minor: '5000' }),
      row('unknown', 1000, { organization_id: 'org-b', estimated_count: 1 }), row('manual', 2000, { month: '2026-10-01' }),
    ], '2026-11-01');
    expect(result.earned).toMatchObject({ current: 190, previous: 20, estimatedCount: 1 });
    expect(result.collected.current).toBe(50);
    expect(result.receivable.current).toBe(140);
    expect(result.monthly[0]).toMatchObject({ commissions: 190, currency: 'ARS' });
    expect(result.organizations.find((org) => org.orgId === 'org-a').earned.current).toBe(180);
  });
  it('keeps currencies separate and does not compare ARS against USD', () => {
    expect(commissionMetric([row('manual', 1000)], [row('manual', 2000, { currency: 'USD' })], 'amount', '')).toMatchObject({ current: 10, previous: null, currency: 'ARS' });
    const result = buildPlatformCommissions([row('manual', 1000), row('bank_transfer', 2000, { currency: 'USD' })], '2026-11-01');
    expect(result.earned.current).toBeNull();
    expect(result.earned.currentByCurrency.map((bucket) => bucket.amount)).toEqual([10, 20]);
  });
  it('does not turn an unknown fee into zero or mark a participant payment as platform cash', () => {
    const result = buildPlatformCommissions([row('manual', 0, { unknown_count: 1 })], '2026-11-01');
    expect(result.earned.current).toBeNull();
    expect(result.collected.current).toBe(0);
    expect(result.receivable.current).toBeNull();
  });
  it.each([0, 2.25, 5, 8])('quotes the captured commission %s without adding it to the participant payment', async (rate) => {
    const result = await quoteOrganizationCommission({ eventId: 'event', amount: 100, capturedFeePercent: rate });
    expect(result).toMatchObject({ feePercent: rate, amount: rate, snapshot: { collection: 'organization_receivable' } });
  });
  it('exports generated, collected and receivable amounts separately', () => {
    const commissions = buildPlatformCommissions([row('manual', 5000), row('provider', 5000, { collected_minor: '5000' })], '2026-11-01');
    const workbook = new ExcelJS.Workbook();
    addPlatformCommissionsSheet({ workbook, report: { commissions } });
    const sheet = workbook.getWorksheet('Comisiones todos los medios');
    expect(sheet.getCell('C4').value).toBe(100);
    expect(sheet.getCell('D4').value).toBe(50);
    expect(sheet.getCell('E4').value).toBe(50);
  });
  it('preserves an existing quoted fee when approving a checkout that already included it in the buyer total', async () => {
    const commission = await quoteRegistrationCommission({ buyer_total: 1050, identifikte_fee_amount: 50, identifikte_fee_percent: 5, currency: 'ARS' }, 'event');
    expect(commission.amount).toBe(50);
    expect(commission.feePercent).toBe(5);
  });
});
