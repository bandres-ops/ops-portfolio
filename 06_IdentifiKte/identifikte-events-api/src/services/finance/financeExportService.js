const db = require('../../config/database');
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const exportJobQueue = require('../exportJobQueue');
const { AppError } = require('../../middleware/errorHandler');
const { MAX_EXPORT_ROWS, DEFAULT_EXPORT_ROWS } = require('../FinanceExportService');
const { getFinanceReport, getOrganizationExportReport } = require('./financeReportService');
const { buildSuperadminPlatformDashboard } = require('./platformFinanceService');
const {
  buildFinanceWorkbook,
  buildFinanceCsv,
  buildOrganizationFinanceWorkbook,
  sanitizeFilenamePart,
} = require('../FinanceExportService');
const PLATFORM_LOGO_PATH = path.join(__dirname, '../../assets/identifikte-logo-fondo-oscuro.png');
const XLSX_COLORS = {
  background: 'FF07131A',
  surface: 'FF10232F',
  border: 'FF29404C',
  primary: 'FF29E0B4',
  secondary: 'FF8B6DFF',
  text: 'FFF4F8FA',
  muted: 'FF9CB0BA',
  warning: 'FFE8B74A',
  danger: 'FFFF7070',
};
const xlsxCurrency = (currency = 'ARS') => `"${String(currency).toUpperCase()}" #,##0`;
const xlsxDate = (value) =>
  value
    ? new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short', year: 'numeric' }).format(
        new Date(value)
      )
    : 'Sin actividad';
const xlsxMonth = (value) =>
  new Intl.DateTimeFormat('es-AR', { month: 'short', year: 'numeric' })
    .format(new Date(value))
    .replace('.', '');
const styleWorkbookSheet = (sheet) => {
  sheet.views = [{ showGridLines: false, state: 'frozen', ySplit: 1 }];
  sheet.pageSetup = {
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.25, right: 0.25, top: 0.35, bottom: 0.35, header: 0.15, footer: 0.15 },
  };
  sheet.properties.defaultRowHeight = 20;
};
const fillRange = (sheet, range, color) =>
  (sheet.getCell(range).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } });
const styleCell = (cell, options = {}) => {
  cell.font = { name: 'Aptos', size: 10, color: { argb: XLSX_COLORS.text }, ...(options.font || {}) };
  cell.alignment = { vertical: 'middle', ...(options.alignment || {}) };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: options.fill || XLSX_COLORS.surface } };
  cell.border = options.border || {
    top: { style: 'thin', color: { argb: XLSX_COLORS.border } },
    left: { style: 'thin', color: { argb: XLSX_COLORS.border } },
    bottom: { style: 'thin', color: { argb: XLSX_COLORS.border } },
    right: { style: 'thin', color: { argb: XLSX_COLORS.border } },
  };
};
const billingLabel = (status) =>
  ({ current: 'Al día', pending: 'Pendiente', overdue: 'Vencido', failed: 'Con fallos' }[status] ||
  status ||
  '-');
const buildPlatformReportWorkbook = (report) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IdentifiKte';
  workbook.company = 'IdentifiKte';
  workbook.subject = 'Reporte operativo y comercial de plataforma';
  workbook.created = new Date();
  const summary = workbook.addWorksheet('Resumen');
  styleWorkbookSheet(summary);
  summary.columns = Array.from({ length: 14 }, (_, index) => ({
    width: index === 0 ? 4 : index === 13 ? 4 : 15,
  }));
  for (let row = 1; row <= 38; row += 1)
    for (let col = 1; col <= 14; col += 1)
      fillRange(summary, `${String.fromCharCode(64 + col)}${row}`, XLSX_COLORS.background);
  if (fs.existsSync(PLATFORM_LOGO_PATH)) {
    const logoId = workbook.addImage({ filename: PLATFORM_LOGO_PATH, extension: 'png' });
    summary.addImage(logoId, { tl: { col: 1.1, row: 1.1 }, ext: { width: 216, height: 54 } });
  }
  summary.mergeCells('E2:M3');
  summary.getCell('E2').value = 'Reporte de IdentifiKte';
  styleCell(summary.getCell('E2'), {
    fill: XLSX_COLORS.background,
    font: { size: 28, bold: true },
    alignment: { vertical: 'bottom' },
  });
  summary.mergeCells('E4:M4');
  summary.getCell('E4').value = `Últimos ${report.period.months} meses · actualizado el ${xlsxDate(
    new Date()
  )}`;
  styleCell(summary.getCell('E4'), {
    fill: XLSX_COLORS.background,
    font: { size: 12, color: { argb: XLSX_COLORS.muted } },
  });
  summary.mergeCells('E5:M5');
  summary.getCell('E5').value = 'Preparado para: Superadministración';
  styleCell(summary.getCell('E5'), {
    fill: XLSX_COLORS.background,
    font: { size: 12, bold: true, color: { argb: XLSX_COLORS.primary } },
  });
  const metricCards = [
    [
      'B8:D11',
      'MRR verificable',
      report.metrics.mrr,
      null,
      `Renovaciones pagadas · ${report.metrics.mrr.unverifiedSubscriptions} sin comprobante · ${report.metrics.mrr.expiredSubscriptions} vencidas`,
    ],
    [
      'E8:G11',
      'Comisiones confirmadas',
      report.metrics.commissionsCollected,
      null,
      'Conciliadas con MP; no implica liquidación',
    ],
    [
      'H8:J11',
      'Volumen de clientes',
      report.metrics.processedVolume,
      null,
      'Ventas de organizadores; no es ingreso propio',
    ],
    ['K8:M11', 'Organizaciones activas', report.platform.activeOrganizations, null, 'Cuentas con actividad'],
  ];
  const metricDisplay = (label, metric, fallbackCurrency) => {
    if (metric?.activeSubscriptions === 0)
      return metric.expiredSubscriptions > 0 ? 'Sin suscripciones vigentes' : 'Sin suscripciones de pago';
    if (metric?.verifiedSubscriptions === 0 && metric?.unverifiedSubscriptions > 0)
      return 'Sin cobros verificables';
    if (metric?.mixedCurrencies)
      return (
        (metric.currentByCurrency || [])
          .map(
            (row) =>
              `${new Intl.NumberFormat('es-AR', {
                style: 'currency',
                currency: row.currency,
                maximumFractionDigits: metric.activeSubscriptions !== undefined ? 2 : 0,
              }).format(row.amount)} ${row.currency}`
          )
          .join(' · ') || '—'
      );
    const value = typeof metric === 'object' && metric !== null ? metric.current : metric;
    const currency = typeof metric === 'object' && metric !== null ? metric.currency : fallbackCurrency;
    return currency
      ? new Intl.NumberFormat('es-AR', {
          style: 'currency',
          currency,
          maximumFractionDigits: metric?.activeSubscriptions !== undefined ? 2 : 0,
        }).format(value || 0)
      : String(value || 0);
  };
  metricCards.forEach(([range, label, value, currency, source]) => {
    const [start, end] = range.split(':');
    const startCell = summary.getCell(start);
    summary.mergeCells(range);
    startCell.value = {
      richText: [
        { text: `${label}\n`, font: { size: 11, color: { argb: XLSX_COLORS.muted }, bold: true } },
        {
          text: metricDisplay(label, value, currency),
          font: { size: 21, bold: true, color: { argb: XLSX_COLORS.primary } },
        },
        {
          text: `\n${source}${value?.mixedCurrencies ? ' · importes separados por moneda' : ''}`,
          font: { size: 9, color: { argb: XLSX_COLORS.muted } },
        },
      ],
    };
    styleCell(startCell, { fill: XLSX_COLORS.surface, alignment: { wrapText: true, indent: 1 } });
    const [, startRow] = start.match(/([A-Z]+)(\d+)/);
    const [, endRow] = end.match(/([A-Z]+)(\d+)/);
    for (let row = Number(startRow); row <= Number(endRow); row += 1) summary.getRow(row).height = 22;
  });
  summary.mergeCells('B13:M13');
  summary.getCell('B13').value = 'Recurrencia, comisiones y actividad de clientes';
  styleCell(summary.getCell('B13'), { fill: XLSX_COLORS.surface, font: { size: 16, bold: true } });
  summary.mergeCells('B14:M14');
  summary.getCell('B14').value =
    'El volumen de entradas es de los organizadores. Los importes no se convierten ni se suman entre monedas.';
  styleCell(summary.getCell('B14'), {
    fill: XLSX_COLORS.surface,
    font: { size: 10, color: { argb: XLSX_COLORS.muted } },
  });
  summary.mergeCells('B29:M29');
  summary.getCell('B29').value =
    'El detalle completo y los datos fuente se incluyen en las pestañas Organizaciones, Mensual y Atención.';
  styleCell(summary.getCell('B29'), {
    fill: XLSX_COLORS.background,
    font: { italic: true, color: { argb: XLSX_COLORS.muted } },
  });
  summary.mergeCells('B32:M32');
  summary.getCell('B32').value = 'IdentifiKte · Datos que conectan oportunidades';
  styleCell(summary.getCell('B32'), {
    fill: XLSX_COLORS.background,
    font: { size: 10, bold: true, color: { argb: XLSX_COLORS.primary } },
    alignment: { horizontal: 'right' },
  });

  const organizations = workbook.addWorksheet('Organizaciones');
  styleWorkbookSheet(organizations);
  organizations.columns = [
    { width: 28 },
    { width: 17 },
    { width: 12 },
    { width: 12 },
    { width: 20 },
    { width: 18 },
    { width: 18 },
    { width: 16 },
    { width: 21 },
  ];
  organizations.mergeCells('A1:I2');
  organizations.getCell('A1').value = 'Rendimiento por organización';
  styleCell(organizations.getCell('A1'), {
    fill: XLSX_COLORS.background,
    font: { size: 20, bold: true, color: { argb: XLSX_COLORS.primary } },
  });
  organizations.getCell('A3').value = `Período: últimos ${report.period.months} meses`;
  styleCell(organizations.getCell('A3'), {
    fill: XLSX_COLORS.background,
    font: { color: { argb: XLSX_COLORS.muted } },
  });
  const orgHeaders = [
    'Organización',
    'Plan',
    'Eventos',
    'Moneda',
    'Comisión confirmada',
    'Volumen vendedor',
    'Estado de cobro',
    'Estado',
    'Última actividad',
  ];
  const orgHeader = organizations.addRow(orgHeaders);
  orgHeader.height = 26;
  orgHeader.eachCell((cell) =>
    styleCell(cell, {
      fill: 'FF173447',
      font: { bold: true },
      alignment: { horizontal: 'center', wrapText: true },
    })
  );
  (report.organizations || [])
    .flatMap((organization) => {
      const currencies = new Set([
        ...(organization.totalVolumeByCurrency || []).map((row) => row.currency),
        ...(organization.platformRevenueByCurrency || []).map((row) => row.currency),
      ]);
      return [...currencies].map((currency) => ({
        organization,
        currency,
        volume: organization.totalVolumeByCurrency?.find((row) => row.currency === currency)?.amount ?? 0,
        commission:
          organization.platformRevenueByCurrency?.find((row) => row.currency === currency)?.amount ??
          'A consultar',
      }));
    })
    .forEach(({ organization, currency, volume, commission }, index) => {
      const row = organizations.addRow([
        organization.orgName,
        organization.planName,
        organization.eventCount,
        currency,
        commission,
        volume,
        billingLabel(organization.billingStatus),
        organization.organizationStatus === 'active' ? 'Activa' : organization.organizationStatus,
        xlsxDate(organization.lastActivity),
      ]);
      row.height = 22;
      row.eachCell((cell) => styleCell(cell, { fill: index % 2 ? 'FF0B1A23' : XLSX_COLORS.surface }));
      row.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };
      if (typeof commission === 'number') row.getCell(5).numFmt = xlsxCurrency(currency);
      row.getCell(6).numFmt = xlsxCurrency(currency);
      const billing = row.getCell(7);
      billing.font = {
        name: 'Aptos',
        bold: true,
        color: {
          argb:
            organization.billingStatus === 'current'
              ? XLSX_COLORS.primary
              : organization.billingStatus === 'pending'
              ? XLSX_COLORS.warning
              : XLSX_COLORS.danger,
        },
      };
    });
  if (organizations.rowCount > orgHeader.number)
    organizations.autoFilter = { from: `A${orgHeader.number}`, to: `I${organizations.rowCount}` };

  const monthly = workbook.addWorksheet('Mensual');
  styleWorkbookSheet(monthly);
  monthly.columns = [{ width: 20 }, { width: 14 }, { width: 24 }, { width: 24 }];
  monthly.mergeCells('A1:D2');
  monthly.getCell('A1').value = 'Evolución mensual';
  styleCell(monthly.getCell('A1'), {
    fill: XLSX_COLORS.background,
    font: { size: 20, bold: true, color: { argb: XLSX_COLORS.primary } },
  });
  monthly.addRow(['Mes', 'Moneda', 'Comisiones confirmadas', 'Volumen vendedor']);
  monthly
    .getRow(3)
    .eachCell((cell) =>
      styleCell(cell, { fill: 'FF173447', font: { bold: true }, alignment: { horizontal: 'center' } })
    );
  (report.monthly || [])
    .flatMap((item) => (item.currency ? [item] : item.totalsByCurrency || []))
    .forEach((item, index) => {
      const month =
        item.month || report.monthly?.find((candidate) => candidate.currency === item.currency)?.month;
      const row = monthly.addRow([
        xlsxMonth(month),
        item.currency,
        item.commissions ?? 0,
        item.volume ?? item.amount ?? 0,
      ]);
      row.eachCell((cell) => styleCell(cell, { fill: index % 2 ? 'FF0B1A23' : XLSX_COLORS.surface }));
      row.getCell(3).numFmt = xlsxCurrency(item.currency || 'ARS');
      row.getCell(4).numFmt = xlsxCurrency(item.currency || 'ARS');
    });
  if (monthly.rowCount > 3) monthly.autoFilter = { from: 'A3', to: `D${monthly.rowCount}` };

  const attention = workbook.addWorksheet('Atención');
  styleWorkbookSheet(attention);
  attention.columns = [
    { width: 18 },
    { width: 28 },
    { width: 18 },
    { width: 19 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
  ];
  attention.mergeCells('A1:G2');
  attention.getCell('A1').value = 'Atención financiera';
  styleCell(attention.getCell('A1'), {
    fill: XLSX_COLORS.background,
    font: { size: 20, bold: true, color: { argb: XLSX_COLORS.warning } },
  });
  attention.addRow(['Tipo', 'Organización', 'Plan', 'Monto', 'Moneda', 'Estado', 'Fecha']);
  attention
    .getRow(3)
    .eachCell((cell) =>
      styleCell(cell, { fill: 'FF173447', font: { bold: true }, alignment: { horizontal: 'center' } })
    );
  (report.alertDetails || []).forEach((item, index) => {
    const row = attention.addRow([
      item.type,
      item.orgName,
      item.planName,
      item.amount,
      item.currency || (item.currencyUnavailable ? 'UNKNOWN' : ''),
      item.status,
      xlsxDate(item.effectiveAt),
    ]);
    row.eachCell((cell) => styleCell(cell, { fill: index % 2 ? 'FF0B1A23' : XLSX_COLORS.surface }));
    if (item.currency && !item.currencyUnavailable) row.getCell(4).numFmt = xlsxCurrency(item.currency);
  });
  if (attention.rowCount > 3) attention.autoFilter = { from: 'A3', to: `G${attention.rowCount}` };
  return workbook;
};
const normalizeExportQuery = (query = {}) => ({
  format: query.format === 'xlsx' ? 'xlsx' : 'csv',
  page: Math.max(1, Number(query.page) || 1),
  limit: Math.min(MAX_EXPORT_ROWS, Math.max(1, Number(query.limit) || DEFAULT_EXPORT_ROWS)),
});
const preparePlatformFinanceExport = async (query = {}) => ({
  workbook: buildPlatformReportWorkbook(await buildSuperadminPlatformDashboard(query)),
  contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  filename: 'identifikte-reporte-plataforma-' + new Date().toISOString().slice(0, 10) + '.xlsx',
});
const prepareReportArtifact = async ({ report, format, filenameBase, eventPage, eventLimit, branding }) => {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${sanitizeFilenamePart(filenameBase)}-${stamp}.${format === 'xlsx' ? 'xlsx' : 'csv'}`;
  if (format === 'xlsx') {
    const workbook = branding
      ? await buildOrganizationFinanceWorkbook(report, branding)
      : (await buildFinanceWorkbook(report, { eventPage, eventLimit })).workbook;
    return {
      body: await workbook.xlsx.writeBuffer(),
      filename,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
  }
  const { eventRows } = await buildFinanceWorkbook(report, { eventPage, eventLimit });
  return { body: await buildFinanceCsv(report, eventRows), filename, contentType: 'text/csv; charset=utf-8' };
};
const prepareOwnerFinanceExport = async ({ organizationId, query = {} }) => {
  const { page, limit } = normalizeExportQuery(query);
  const { report, organization } = await getOrganizationExportReport(organizationId);
  return prepareReportArtifact({
    report,
    format: 'xlsx',
    filenameBase: 'reporte-financiero',
    eventPage: page,
    eventLimit: limit,
    branding: {
      organizationName: organization.name || 'Tu organización',
      currency: report.summary.defaultCurrency,
      logoPath: PLATFORM_LOGO_PATH,
      feePercent: report.summary.feePercent,
    },
  });
};
const prepareSuperadminFinanceExport = async (query = {}) => {
  const { format, page, limit } = normalizeExportQuery(query);
  const report = await getFinanceReport({ organizationId: null });
  return prepareReportArtifact({
    report,
    format,
    filenameBase: 'reporte-financiero-global',
    eventPage: page,
    eventLimit: limit,
  });
};
const getFinanceExportStatus = async ({ jobId, user }) => {
  const job = await exportJobQueue.getExportJobStatus(db, jobId);

  if (!job) {
    throw new AppError('Job de exportación no encontrado', 404, 'NOT_FOUND');
  }

  // Verify access
  if (job.organization_id && user.organizationId !== job.organization_id && user.role !== 'superadmin') {
    throw new AppError('No tienes acceso a este job', 403, 'FORBIDDEN');
  }

  return {
    id: job.id,
    status: job.status,
    fileUrl: job.file_url,
    errorMessage: job.error_message,
    createdAt: job.created_at,
    completedAt: job.completed_at,
  };
};
module.exports = {
  buildPlatformReportWorkbook,
  preparePlatformFinanceExport,
  prepareOwnerFinanceExport,
  prepareSuperadminFinanceExport,
  getFinanceExportStatus,
  normalizeExportQuery,
};
