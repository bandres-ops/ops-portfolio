const XLSX = require('xlsx');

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

const buildFinanceWorkbook = (report, { eventPage = 1, eventLimit = MAX_EXPORT_ROWS } = {}) => {
  const workbook = XLSX.utils.book_new();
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
    evento: row.eventName,
    slug: row.eventSlug,
    estado: row.eventStatus,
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

  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(summaryRows), 'resumen');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(monthlyRows), 'mensual');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(eventSheetRows), 'eventos');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(categoryRows), 'categorias');

  return { workbook, eventRows };
};

const buildFinanceCsv = (report, eventRows = []) => {
  const rows = eventRows.map((row) => ({
    evento: row.eventName,
    slug: row.eventSlug,
    estado: row.eventStatus,
    ingresos: toNumber(row.income),
    pendientes_de_cobro: toNumber(row.pendingCollection),
    tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
    tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
    promedio_por_inscripcion: toNumber(row.averagePerRegistration),
  }));

  const sheet = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(sheet, { FS: ',', RS: '\n' });
  return `\ufeff${csv}`;
};

const sendFinanceExport = (res, { report, format, filenameBase, eventPage, eventLimit }) => {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeBase = sanitizeFilenamePart(filenameBase);
  const filename = `${safeBase}-${stamp}.${format === 'xlsx' ? 'xlsx' : 'csv'}`;
  const { workbook, eventRows } = buildFinanceWorkbook(report, { eventPage, eventLimit });

  if (format === 'xlsx') {
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(buffer);
  }

  const csv = buildFinanceCsv(report, eventRows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.send(csv);
};

module.exports = {
  MAX_EXPORT_ROWS,
  DEFAULT_EXPORT_ROWS,
  normalizeMonthLabel,
  sendFinanceExport,
};
