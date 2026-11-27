const ExcelJS = require('exceljs');
const { safeSpreadsheetText } = require('./exportFormatting');
const buildFinanceCsv = async (report, eventRows = []) => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('eventos');

  const rows = eventRows.flatMap((row) =>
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

  if (rows.length > 0) {
    sheet.columns = Object.keys(rows[0]).map((key) => ({ header: key, key: key }));
    sheet.addRows(rows);
  }

  const buffer = await workbook.csv.writeBuffer({ sheetName: 'eventos', formatterOptions: { quote: '"' } });
  return `\ufeff${buffer.toString('utf-8')}`;
};
module.exports = { buildFinanceCsv };
