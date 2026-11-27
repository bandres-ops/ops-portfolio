const { buildPlatformReportWorkbook } = require('./platformWorkbook');
const { PLATFORM_LOGO_PATH } = require('./exportBranding');
const db = require('../../config/database');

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
