const { MAX_EXPORT_ROWS } = require('./exportFormatting');
const ExcelJS = require('exceljs');
const { normalizeMonthLabel } = require('./exportFormatting');
const { safeSpreadsheetText } = require('./exportFormatting');
const buildFinanceWorkbook = async (report, { eventPage = 1, eventLimit = MAX_EXPORT_ROWS } = {}) => {
  const workbook = new ExcelJS.Workbook();
  const eventOffset = (eventPage - 1) * eventLimit;
  const eventRows = (report.events || []).slice(eventOffset, eventOffset + eventLimit);

  const summaryBuckets = report.summary.totalsByCurrency?.length
    ? report.summary.totalsByCurrency
    : [
        {
          currency: report.summary.currency || 'ARS',
          totalIncome: report.summary.totalIncome,
          pendingCollection: report.summary.pendingCollection,
          averagePerRegistration: report.summary.averagePerRegistration,
        },
      ];
  const summaryRows = summaryBuckets
    .flatMap((bucket) => [
      { metric: `ingresos_totales_${bucket.currency}`, currency: bucket.currency, value: bucket.totalIncome },
      {
        metric: `pendientes_de_cobro_${bucket.currency}`,
        currency: bucket.currency,
        value: bucket.pendingCollection,
      },
      {
        metric: `promedio_por_inscripcion_${bucket.currency}`,
        currency: bucket.currency,
        value: bucket.averagePerRegistration,
      },
    ])
    .concat([
      { metric: 'tickets_vendidos', value: Number.parseInt(report.summary.ticketsSold, 10) || 0 },
      { metric: 'tickets_pendientes', value: Number.parseInt(report.summary.ticketsPending, 10) || 0 },
    ]);

  const monthlyRows = (report.monthly || []).flatMap((row) =>
    (row.totalsByCurrency?.length
      ? row.totalsByCurrency
      : [
          {
            currency: row.currency || report.summary.currency || 'ARS',
            income: row.income,
            pendingCollection: row.pendingCollection,
          },
        ]
    ).map((bucket) => ({
      mes: row.label || normalizeMonthLabel(row.month),
      moneda: bucket.currency,
      ingresos: bucket.income,
      pendientes_de_cobro: bucket.pendingCollection,
      tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
      tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
    }))
  );

  const eventSheetRows = eventRows.flatMap((row) =>
    (row.totalsByCurrency?.length
      ? row.totalsByCurrency
      : [
          {
            currency: row.currency || report.summary.currency || 'ARS',
            income: row.income,
            pendingCollection: row.pendingCollection,
            averagePerRegistration: row.averagePerRegistration,
          },
        ]
    ).map((bucket) => ({
      evento: safeSpreadsheetText(row.eventName),
      slug: safeSpreadsheetText(row.eventSlug),
      estado: safeSpreadsheetText(row.eventStatus),
      moneda: bucket.currency,
      ingresos: bucket.income,
      pendientes_de_cobro: bucket.pendingCollection,
      tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
      tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
      promedio_por_inscripcion: bucket.averagePerRegistration,
    }))
  );

  const categoryRows = (report.ticketCategories || []).flatMap((row) =>
    (row.totalsByCurrency?.length
      ? row.totalsByCurrency
      : [
          {
            currency: row.currency || report.summary.currency || 'ARS',
            income: row.income,
            averagePrice: row.averagePrice,
          },
        ]
    ).map((bucket) => ({
      categoria: row.ticketCategory,
      moneda: bucket.currency,
      ingresos: bucket.income,
      tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
      tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
      promedio: bucket.averagePrice,
    }))
  );

  const addSheet = (name, rows) => {
    const sheet = workbook.addWorksheet(name);
    if (rows.length > 0) {
      sheet.columns = Object.keys(rows[0]).map((key) => ({ header: key, key: key }));
      sheet.addRows(rows);
    }
  };

  addSheet('resumen', summaryRows);
  addSheet('mensual', monthlyRows);
  addSheet('eventos', eventSheetRows);
  addSheet('categorias', categoryRows);

  return { workbook, eventRows };
};
module.exports = { buildFinanceWorkbook };
