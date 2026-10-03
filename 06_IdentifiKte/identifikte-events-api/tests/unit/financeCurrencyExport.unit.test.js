import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ExcelJS = require('exceljs');
const { buildFinanceExportBuffer, buildOrganizationFinanceWorkbook } = require('../../src/services/FinanceExportService.js');

const mixedReport = {
  summary: {
    currency: null,
    totalIncome: null,
    pendingCollection: null,
    averagePerRegistration: null,
    ticketsSold: 2,
    ticketsPending: 0,
    totalsByCurrency: [
      { currency: 'ARS', totalIncome: 100, pendingCollection: 0, averagePerRegistration: 108 },
      { currency: 'USD', totalIncome: 20, pendingCollection: 0, averagePerRegistration: 22 },
    ],
  },
  monthly: [{ month: '2026-09-01', label: 'sep 2026', totalsByCurrency: [
    { currency: 'ARS', income: 100, pendingCollection: 0, netMovement: 100 },
    { currency: 'USD', income: 20, pendingCollection: 0, netMovement: 20 },
  ] }],
  events: [{ eventName: 'Evento mixto', eventSlug: 'evento-mixto', eventStatus: 'finished', totalsByCurrency: [
    { currency: 'ARS', income: 100, pendingCollection: 0, averagePerRegistration: 108 },
    { currency: 'USD', income: 20, pendingCollection: 0, averagePerRegistration: 22 },
  ] }],
  ticketCategories: [],
};

describe('multi-currency financial exports', () => {
  it('writes one CSV row per event currency with the currency code beside each amount', async () => {
    const { buffer } = await buildFinanceExportBuffer({ report: mixedReport, format: 'csv' });
    const csv = buffer.toString('utf8');
    expect(csv).toContain('moneda');
    expect(csv).toContain('ARS');
    expect(csv).toContain('USD');
    expect(csv).not.toContain('120');
  });

  it('writes currency-specific rows in XLSX sheets and never a cross-currency total', async () => {
    const { buffer } = await buildFinanceExportBuffer({ report: mixedReport, format: 'xlsx' });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const summary = workbook.getWorksheet('resumen');
    const eventRows = workbook.getWorksheet('eventos');
    expect(summary.getColumn(2).values).toEqual(expect.arrayContaining(['ARS', 'USD']));
    expect(eventRows.getColumn(4).values).toEqual(expect.arrayContaining(['ARS', 'USD']));
    expect(eventRows.getColumn(5).values).toEqual(expect.arrayContaining([100, 20]));
    expect(eventRows.getColumn(5).values).not.toContain(120);
  });

  it('keeps organization workbook monthly and event totals partitioned by currency', async () => {
    const workbook = await buildOrganizationFinanceWorkbook(mixedReport, { currency: 'ARS', feePercent: 8 });
    const sheet = workbook.getWorksheet('Reporte financiero');
    const rows = sheet.getSheetValues().flat().filter((value) => ['ARS', 'USD'].includes(value));
    expect(rows).toContain('ARS');
    expect(rows).toContain('USD');
    const amounts = sheet.getSheetValues().flat().filter((value) => typeof value === 'number');
    expect(amounts).not.toContain(120);
  });
});
