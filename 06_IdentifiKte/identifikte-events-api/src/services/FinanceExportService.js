const ExcelJS = require('exceljs');

const MAX_EXPORT_ROWS = 100;
const DEFAULT_EXPORT_ROWS = 50;

const monthLabelFormatter = new Intl.DateTimeFormat('es-AR', {
  month: 'short',
  year: 'numeric',
});

const toNumber = (value) => Number.parseFloat(value || 0);

const normalizeMonthLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  return monthLabelFormatter.format(date).replace('.', '');
};

const sanitizeFilenamePart = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'report';

// Spreadsheet applications may evaluate user-controlled text beginning with
// these characters as a formula. Prefixing only dangerous text keeps normal
// values and numeric cells unchanged while making CSV and XLSX exports safe.
const safeSpreadsheetText = (value) => {
  if (value === null || value === undefined) return value;
  const text = String(value);
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
};

const buildFinanceWorkbook = async (report, { eventPage = 1, eventLimit = MAX_EXPORT_ROWS } = {}) => {
  const workbook = new ExcelJS.Workbook();
  const eventOffset = (eventPage - 1) * eventLimit;
  const eventRows = (report.events || []).slice(eventOffset, eventOffset + eventLimit);

  const summaryRows = [
    { metric: 'ingresos_totales', value: toNumber(report.summary.totalIncome) },
    { metric: 'pendientes_de_cobro', value: toNumber(report.summary.pendingCollection) },
    { metric: 'tickets_vendidos', value: Number.parseInt(report.summary.ticketsSold, 10) || 0 },
    { metric: 'tickets_pendientes', value: Number.parseInt(report.summary.ticketsPending, 10) || 0 },
    { metric: 'promedio_por_inscripcion', value: toNumber(report.summary.averagePerRegistration) },
  ];

  const monthlyRows = (report.monthly || []).map((row) => ({
    mes: row.label || normalizeMonthLabel(row.month),
    ingresos: toNumber(row.income),
    pendientes_de_cobro: toNumber(row.pendingCollection),
    tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
    tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
  }));

  const eventSheetRows = eventRows.map((row) => ({
    evento: safeSpreadsheetText(row.eventName),
    slug: safeSpreadsheetText(row.eventSlug),
    estado: safeSpreadsheetText(row.eventStatus),
    ingresos: toNumber(row.income),
    pendientes_de_cobro: toNumber(row.pendingCollection),
    tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
    tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
    promedio_por_inscripcion: toNumber(row.averagePerRegistration),
  }));

  const categoryRows = (report.ticketCategories || []).map((row) => ({
    categoria: row.ticketCategory,
    ingresos: toNumber(row.income),
    tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
    tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
    promedio: toNumber(row.averagePrice),
  }));

  const addSheet = (name, rows) => {
    const sheet = workbook.addWorksheet(name);
    if (rows.length > 0) {
      sheet.columns = Object.keys(rows[0]).map(key => ({ header: key, key: key }));
      sheet.addRows(rows);
    }
  };

  addSheet('resumen', summaryRows);
  addSheet('mensual', monthlyRows);
  addSheet('eventos', eventSheetRows);
  addSheet('categorias', categoryRows);

  return { workbook, eventRows };
};

const buildFinanceCsv = async (report, eventRows = []) => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('eventos');
  
  const rows = eventRows.map((row) => ({
    evento: safeSpreadsheetText(row.eventName),
    slug: safeSpreadsheetText(row.eventSlug),
    estado: safeSpreadsheetText(row.eventStatus),
    ingresos: toNumber(row.income),
    pendientes_de_cobro: toNumber(row.pendingCollection),
    tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
    tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
    promedio_por_inscripcion: toNumber(row.averagePerRegistration),
  }));

  if (rows.length > 0) {
    sheet.columns = Object.keys(rows[0]).map(key => ({ header: key, key: key }));
    sheet.addRows(rows);
  }

  const buffer = await workbook.csv.writeBuffer({ sheetName: 'eventos', formatterOptions: { quote: '"' } });
  return `\ufeff${buffer.toString('utf-8')}`;
};

const sendFinanceExport = async (res, { report, format, filenameBase, eventPage, eventLimit }) => {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeBase = sanitizeFilenamePart(filenameBase);
  const filename = `${safeBase}-${stamp}.${format === 'xlsx' ? 'xlsx' : 'csv'}`;
  
  if (format === 'xlsx') {
    const { workbook } = await buildFinanceWorkbook(report, { eventPage, eventLimit });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    const buffer = await workbook.xlsx.writeBuffer();
    return res.send(buffer);
  }

  const { eventRows } = await buildFinanceWorkbook(report, { eventPage, eventLimit });
  const csv = await buildFinanceCsv(report, eventRows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.send(csv);
};

const buildFinanceExportBuffer = async ({ report, format, eventPage, eventLimit }) => {
  if (format === 'xlsx') {
    const { workbook } = await buildFinanceWorkbook(report, { eventPage, eventLimit });
    return { buffer: await workbook.xlsx.writeBuffer(), contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  }
  const { eventRows } = await buildFinanceWorkbook(report, { eventPage, eventLimit });
  return { buffer: Buffer.from(await buildFinanceCsv(report, eventRows), 'utf8'), contentType: 'text/csv; charset=utf-8' };
};

module.exports = {
  MAX_EXPORT_ROWS,
  DEFAULT_EXPORT_ROWS,
  normalizeMonthLabel,
  sendFinanceExport,
  buildFinanceExportBuffer,
};
