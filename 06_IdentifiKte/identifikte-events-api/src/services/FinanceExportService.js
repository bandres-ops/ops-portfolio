const ExcelJS = require('exceljs');
const fs = require('fs');

const MAX_EXPORT_ROWS = 100;
const DEFAULT_EXPORT_ROWS = 50;

const monthLabelFormatter = new Intl.DateTimeFormat('es-AR', {
  month: 'short',
  year: 'numeric',
});

const toNumber = (value) => Number.parseFloat(value || 0);

const REPORT_COLORS = {
  navy: '071D2A',
  navySoft: '0C2D3E',
  teal: '10D7B2',
  cyan: '3DE9E1',
  text: 'F5FBFF',
  muted: 'A8BBC8',
  border: '214555',
  surface: 'EAF3F6',
  surfaceAlt: 'F6FAFB',
  success: '0B7D61',
  warning: '9A6500',
};

const moneyFormat = (currency = 'ARS') => `"${currency}" #,##0`;
const formatCurrencyForLabel = (value, currency = 'ARS') => new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency,
  maximumFractionDigits: 0,
}).format(toNumber(value));
const formatCurrencyBuckets = (value, currency, buckets, field) => {
  if (Array.isArray(buckets) && buckets.length > 1) return buckets.map((bucket) => `${formatCurrencyForLabel(bucket[field], bucket.currency)} ${bucket.currency}`).join(' · ');
  return value == null ? '—' : formatCurrencyForLabel(value, currency || buckets?.[0]?.currency || 'ARS');
};

const addBorder = (cell) => {
  cell.border = {
    top: { style: 'thin', color: { argb: REPORT_COLORS.border } },
    left: { style: 'thin', color: { argb: REPORT_COLORS.border } },
    bottom: { style: 'thin', color: { argb: REPORT_COLORS.border } },
    right: { style: 'thin', color: { argb: REPORT_COLORS.border } },
  };
};

const buildOrganizationFinanceWorkbook = async (report, {
  organizationName = 'Tu organización',
  currency = 'ARS',
  logoPath = null,
  feePercent = 0,
} = {}) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IdentifiKte';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Reporte financiero', {
    views: [{ showGridLines: false, state: 'frozen', ySplit: 14 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  sheet.properties.defaultRowHeight = 20;
  sheet.columns = [
    { width: 32 }, { width: 15 }, { width: 30 }, { width: 30 },
    { width: 30 }, { width: 30 }, { width: 30 }, { width: 30 }, { width: 35 },
  ];

  for (let row = 1; row <= 6; row += 1) {
    for (let column = 1; column <= 8; column += 1) {
      sheet.getCell(row, column).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: REPORT_COLORS.navy } };
    }
  }
  sheet.mergeCells('A1:F2');
  sheet.mergeCells('A3:I3');
  sheet.mergeCells('A4:I4');
  sheet.getCell('A1').value = 'Reporte financiero';
  sheet.getCell('A1').font = { name: 'Aptos Display', size: 25, bold: true, color: { argb: REPORT_COLORS.text } };
  sheet.getCell('A1').alignment = { vertical: 'bottom' };
  sheet.getCell('A3').value = organizationName;
  sheet.getCell('A3').font = { name: 'Aptos', size: 13, bold: true, color: { argb: REPORT_COLORS.teal } };
  sheet.getCell('A4').value = `Datos reales de la organización · Generado el ${new Intl.DateTimeFormat('es-AR', { dateStyle: 'long', timeStyle: 'short' }).format(new Date())}`;
  sheet.getCell('A4').font = { name: 'Aptos', size: 10, color: { argb: REPORT_COLORS.muted } };
  sheet.getRow(1).height = 28;
  sheet.getRow(2).height = 18;

  if (logoPath && fs.existsSync(logoPath)) {
    const logoId = workbook.addImage({ buffer: fs.readFileSync(logoPath), extension: 'png' });
    sheet.addImage(logoId, { tl: { col: 6.15, row: 0.55 }, ext: { width: 152, height: 38 } });
  }

  const summary = report.summary || {};
  const effectiveFeePercent = Math.max(0, toNumber(feePercent));
  const grossIncome = summary.totalIncome == null ? null : toNumber(summary.totalIncome);
  const currencyBuckets = summary.totalsByCurrency || [];
  const bucketsHaveMixedCurrency = currencyBuckets.length > 1;
  const platformDeduction = grossIncome == null ? null : grossIncome * (effectiveFeePercent / 100);
  const organizerNetIncome = grossIncome == null ? null : grossIncome - platformDeduction;
  const deductionBuckets = currencyBuckets.map((bucket) => ({ currency: bucket.currency, amount: toNumber(bucket.totalIncome) * effectiveFeePercent / 100 }));
  const netBuckets = currencyBuckets.map((bucket) => ({ currency: bucket.currency, amount: toNumber(bucket.totalIncome) * (1 - effectiveFeePercent / 100) }));
  const metrics = [
    { label: 'Recaudación bruta', value: bucketsHaveMixedCurrency ? formatCurrencyBuckets(null, currency, currencyBuckets, 'totalIncome') : grossIncome, format: moneyFormat(currency), note: 'Cobros confirmados por moneda' },
    { label: `Deducción IdentifiKte (${effectiveFeePercent.toLocaleString('es-AR')}%)`, value: bucketsHaveMixedCurrency ? deductionBuckets.map((bucket) => `${formatCurrencyForLabel(bucket.amount, bucket.currency)} ${bucket.currency}`).join(' · ') : platformDeduction, format: moneyFormat(currency), note: 'Comisión calculada por moneda' },
    { label: 'Neto para la organización', value: bucketsHaveMixedCurrency ? netBuckets.map((bucket) => `${formatCurrencyForLabel(bucket.amount, bucket.currency)} ${bucket.currency}`).join(' · ') : organizerNetIncome, format: moneyFormat(currency), note: 'Bruto menos comisión, por moneda' },
    { label: 'Entradas pagadas', value: Number(summary.ticketsPaid ?? summary.ticketsSold ?? 0), format: '#,##0', note: 'Inscripciones cobradas' },
  ];
  metrics.forEach((metric, index) => {
    const startColumn = 1 + index * 2;
    for (let row = 8; row <= 11; row += 1) {
      for (let column = startColumn; column <= startColumn + 1; column += 1) {
        const cell = sheet.getCell(row, column);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: REPORT_COLORS.navySoft } };
        addBorder(cell);
      }
    }
    sheet.mergeCells(8, startColumn, 8, startColumn + 1);
    sheet.mergeCells(9, startColumn, 10, startColumn + 1);
    sheet.mergeCells(11, startColumn, 11, startColumn + 1);
    const labelCell = sheet.getCell(8, startColumn);
    labelCell.value = metric.label;
    labelCell.font = { name: 'Aptos', size: 11, color: { argb: REPORT_COLORS.text }, bold: true };
    labelCell.alignment = { vertical: 'middle', horizontal: 'left' };
    const valueCell = sheet.getCell(9, startColumn);
    valueCell.value = metric.value == null ? '—' : metric.value;
    if (typeof metric.value === 'number') valueCell.numFmt = metric.format;
    valueCell.font = { name: 'Aptos Display', size: 18, bold: true, color: { argb: REPORT_COLORS.teal } };
    valueCell.alignment = { vertical: 'middle' };
    const noteCell = sheet.getCell(11, startColumn);
    noteCell.value = metric.note;
    noteCell.font = { name: 'Aptos', size: 9, color: { argb: REPORT_COLORS.muted } };
  });
  [8, 9, 10, 11].forEach((row, index) => { sheet.getRow(row).height = index === 2 ? 28 : 18; });

  sheet.mergeCells('A13:I13');
  sheet.getCell('A13').value = bucketsHaveMixedCurrency
    ? `Liquidación estimada por moneda · ${currencyBuckets.map((bucket) => `${formatCurrencyForLabel(bucket.totalIncome, bucket.currency)} ${bucket.currency} − ${formatCurrencyForLabel(toNumber(bucket.totalIncome) * effectiveFeePercent / 100, bucket.currency)} ${bucket.currency} = ${formatCurrencyForLabel(toNumber(bucket.totalIncome) * (1 - effectiveFeePercent / 100), bucket.currency)} ${bucket.currency}`).join(' · ')}`
    : `Liquidación estimada · Recaudación bruta ${formatCurrencyForLabel(grossIncome, currency)} − comisión IdentifiKte (${effectiveFeePercent.toLocaleString('es-AR')}%) ${formatCurrencyForLabel(platformDeduction, currency)} = neto ${formatCurrencyForLabel(organizerNetIncome, currency)}`;
  sheet.getCell('A13').font = { name: 'Aptos', size: 10, bold: true, color: { argb: REPORT_COLORS.success } };
  sheet.getCell('A13').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'E7F8F2' } };
  sheet.getCell('A13').alignment = { vertical: 'middle' };
  addBorder(sheet.getCell('A13'));
  sheet.getRow(13).height = 24;

  sheet.mergeCells('A15:I15');
  sheet.getCell('A15').value = 'Evolución mensual';
  sheet.getCell('A15').font = { name: 'Aptos Display', size: 15, bold: true, color: { argb: REPORT_COLORS.navy } };
  const monthlyHeader = sheet.getRow(16);
  ['Mes', 'Moneda', 'Recaudación', 'Pendiente de cobro', 'Entradas vendidas', 'Entradas pendientes', 'Reembolsos', 'Adicionales', 'Saldo acumulado'].forEach((label, index) => {
    const cell = monthlyHeader.getCell(index + 1);
    cell.value = label;
    cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: REPORT_COLORS.text } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: REPORT_COLORS.navySoft } };
    cell.alignment = { vertical: 'middle' };
    addBorder(cell);
  });
  monthlyHeader.height = 24;
  const monthlyRows = (report.monthly || []).slice(-12).flatMap((row) => (row.totalsByCurrency?.length ? row.totalsByCurrency.map((bucket) => ({ row, bucket })) : [{ row, bucket: { currency: row.currency || currency, income: row.income, pendingCollection: row.pendingCollection, refundedAmount: row.refundedAmount, addonsIncome: row.addonsIncome, netMovement: row.netMovement } }]));
  monthlyRows.forEach(({ row, bucket }, index) => {
    const excelRow = sheet.getRow(17 + index);
    const values = [
      row.label || normalizeMonthLabel(row.month), bucket.currency, bucket.income ?? 0, bucket.pendingCollection ?? 0,
      Number(row.ticketsSold || 0), Number(row.ticketsPending || 0), bucket.refundedAmount ?? 0,
      bucket.addonsIncome ?? 0, bucket.netMovement ?? 0,
    ];
    values.forEach((value, col) => {
      const cell = excelRow.getCell(col + 1);
      cell.value = value;
      cell.font = { name: 'Aptos', size: 10, color: { argb: '173547' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: index % 2 ? REPORT_COLORS.surfaceAlt : REPORT_COLORS.surface } };
      cell.alignment = { vertical: 'middle', horizontal: col === 0 ? 'left' : 'right' };
      if ([2, 3, 6, 7, 8].includes(col)) cell.numFmt = moneyFormat(bucket.currency || currency);
      if ([4, 5].includes(col)) cell.numFmt = '#,##0';
      addBorder(cell);
    });
  });

  const eventsStart = 19 + monthlyRows.length;
  sheet.mergeCells(`A${eventsStart}:I${eventsStart}`);
  sheet.getCell(`A${eventsStart}`).value = 'Rendimiento por evento';
  sheet.getCell(`A${eventsStart}`).font = { name: 'Aptos Display', size: 15, bold: true, color: { argb: REPORT_COLORS.navy } };
  const eventHeader = sheet.getRow(eventsStart + 1);
  ['Evento', 'Estado', 'Fecha', 'Entradas pagadas', 'Pendientes', 'Check-ins', 'Moneda', 'Recaudación', 'Promedio por inscripción'].forEach((label, index) => {
    const cell = eventHeader.getCell(index + 1);
    cell.value = label;
    cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: REPORT_COLORS.text } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: REPORT_COLORS.navySoft } };
    addBorder(cell);
  });
  eventHeader.height = 24;
  (report.events || []).flatMap((event) => (event.totalsByCurrency?.length ? event.totalsByCurrency.map((bucket) => ({ event, bucket })) : [{ event, bucket: { currency: event.currency || currency, income: event.income, pendingCollection: event.pendingCollection, averagePerRegistration: event.averagePerRegistration } }])).forEach(({ event, bucket }, index) => {
    const row = sheet.getRow(eventsStart + 2 + index);
    const values = [
      safeSpreadsheetText(event.eventName), String(event.eventStatus || 'Sin estado'),
      event.eventDate ? new Date(event.eventDate) : '', Number(event.ticketsPaid ?? event.ticketsSold ?? 0),
      Number(event.ticketsPending || 0), Number(event.checkIns || 0), bucket.currency, bucket.income ?? 0, bucket.averagePerRegistration ?? 0,
    ];
    values.forEach((value, col) => {
      const cell = row.getCell(col + 1);
      cell.value = value;
      cell.font = { name: 'Aptos', size: 10, color: { argb: '173547' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: index % 2 ? REPORT_COLORS.surfaceAlt : REPORT_COLORS.surface } };
      cell.alignment = { vertical: 'middle', horizontal: col >= 3 ? 'right' : 'left' };
      if (col === 2 && value) cell.numFmt = 'dd mmm yyyy';
      if ([7, 8].includes(col)) cell.numFmt = moneyFormat(bucket.currency || currency);
      if ([3, 4, 5].includes(col)) cell.numFmt = '#,##0';
      addBorder(cell);
    });
  });
  sheet.autoFilter = { from: { row: eventsStart + 1, column: 1 }, to: { row: eventsStart + 1, column: 9 } };
  sheet.pageMargins = { left: 0.25, right: 0.25, top: 0.35, bottom: 0.35, header: 0.15, footer: 0.15 };
  sheet.headerFooter.oddFooter = '&LIdentifiKte · Datos reales de la organización&RPágina &P de &N';
  return workbook;
};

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

  const summaryBuckets = report.summary.totalsByCurrency?.length
    ? report.summary.totalsByCurrency
    : [{ currency: report.summary.currency || 'ARS', totalIncome: report.summary.totalIncome, pendingCollection: report.summary.pendingCollection, averagePerRegistration: report.summary.averagePerRegistration }];
  const summaryRows = summaryBuckets.flatMap((bucket) => [
    { metric: `ingresos_totales_${bucket.currency}`, currency: bucket.currency, value: bucket.totalIncome },
    { metric: `pendientes_de_cobro_${bucket.currency}`, currency: bucket.currency, value: bucket.pendingCollection },
    { metric: `promedio_por_inscripcion_${bucket.currency}`, currency: bucket.currency, value: bucket.averagePerRegistration },
  ]).concat([
    { metric: 'tickets_vendidos', value: Number.parseInt(report.summary.ticketsSold, 10) || 0 },
    { metric: 'tickets_pendientes', value: Number.parseInt(report.summary.ticketsPending, 10) || 0 },
  ]);

  const monthlyRows = (report.monthly || []).flatMap((row) => (row.totalsByCurrency?.length ? row.totalsByCurrency : [{ currency: row.currency || report.summary.currency || 'ARS', income: row.income, pendingCollection: row.pendingCollection }]).map((bucket) => ({
    mes: row.label || normalizeMonthLabel(row.month),
    moneda: bucket.currency,
    ingresos: bucket.income,
    pendientes_de_cobro: bucket.pendingCollection,
    tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
    tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
  })));

  const eventSheetRows = eventRows.flatMap((row) => (row.totalsByCurrency?.length ? row.totalsByCurrency : [{ currency: row.currency || report.summary.currency || 'ARS', income: row.income, pendingCollection: row.pendingCollection, averagePerRegistration: row.averagePerRegistration }]).map((bucket) => ({
    evento: safeSpreadsheetText(row.eventName),
    slug: safeSpreadsheetText(row.eventSlug),
    estado: safeSpreadsheetText(row.eventStatus),
    moneda: bucket.currency,
    ingresos: bucket.income,
    pendientes_de_cobro: bucket.pendingCollection,
    tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
    tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
    promedio_por_inscripcion: bucket.averagePerRegistration,
  })));

  const categoryRows = (report.ticketCategories || []).flatMap((row) => (row.totalsByCurrency?.length ? row.totalsByCurrency : [{ currency: row.currency || report.summary.currency || 'ARS', income: row.income, averagePrice: row.averagePrice }]).map((bucket) => ({
    categoria: row.ticketCategory,
    moneda: bucket.currency,
    ingresos: bucket.income,
    tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
    tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
    promedio: bucket.averagePrice,
  })));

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
  
  const rows = eventRows.flatMap((row) => (row.totalsByCurrency?.length ? row.totalsByCurrency : [{ currency: row.currency || report.summary.currency || 'ARS', income: row.income, pendingCollection: row.pendingCollection, averagePerRegistration: row.averagePerRegistration }]).map((bucket) => ({
    evento: safeSpreadsheetText(row.eventName),
    slug: safeSpreadsheetText(row.eventSlug),
    estado: safeSpreadsheetText(row.eventStatus),
    moneda: bucket.currency,
    ingresos: bucket.income,
    pendientes_de_cobro: bucket.pendingCollection,
    tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
    tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
    promedio_por_inscripcion: bucket.averagePerRegistration,
  })));

  if (rows.length > 0) {
    sheet.columns = Object.keys(rows[0]).map(key => ({ header: key, key: key }));
    sheet.addRows(rows);
  }

  const buffer = await workbook.csv.writeBuffer({ sheetName: 'eventos', formatterOptions: { quote: '"' } });
  return `\ufeff${buffer.toString('utf-8')}`;
};

const sendFinanceExport = async (res, { report, format, filenameBase, eventPage, eventLimit, branding }) => {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeBase = sanitizeFilenamePart(filenameBase);
  const filename = `${safeBase}-${stamp}.${format === 'xlsx' ? 'xlsx' : 'csv'}`;
  
  if (format === 'xlsx') {
    const workbook = branding
      ? await buildOrganizationFinanceWorkbook(report, branding)
      : (await buildFinanceWorkbook(report, { eventPage, eventLimit })).workbook;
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
  buildOrganizationFinanceWorkbook,
};
