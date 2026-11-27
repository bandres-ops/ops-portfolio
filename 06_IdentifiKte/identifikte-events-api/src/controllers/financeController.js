const reportService = require('../services/finance/financeReportService');
const platformService = require('../services/finance/platformFinanceService');
const exportService = require('../services/finance/financeExportService');
const sendArtifact = (res, artifact) => {
  res.setHeader('Content-Type', artifact.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${artifact.filename}"`);
  return res.send(artifact.body);
};
const getEventFinanceDashboard = async (req, res, next) => {
  try {
    res.json({ success: true, data: await reportService.getEventFinanceReport(req.params.eventId) });
  } catch (error) {
    next(error);
  }
};
const getOwnerFinanceDashboard = async (req, res, next) => {
  try {
    res.json({ success: true, data: await reportService.getOwnerFinanceReport(req.user.organizationId) });
  } catch (error) {
    next(error);
  }
};
const getSuperadminFinanceDashboard = async (_req, res, next) => {
  try {
    res.json({ success: true, data: await reportService.getFinanceReport() });
  } catch (error) {
    next(error);
  }
};
const getSuperadminPlatformDashboard = async (req, res, next) => {
  try {
    res.json({ success: true, data: await platformService.buildSuperadminPlatformDashboard(req.query) });
  } catch (error) {
    next(error);
  }
};
const exportOwnerFinanceDashboard = async (req, res, next) => {
  try {
    return sendArtifact(
      res,
      await exportService.prepareOwnerFinanceExport({
        organizationId: req.user.organizationId,
        query: req.query,
      })
    );
  } catch (error) {
    next(error);
  }
};
const exportSuperadminFinanceDashboard = async (req, res, next) => {
  try {
    return sendArtifact(res, await exportService.prepareSuperadminFinanceExport(req.query));
  } catch (error) {
    next(error);
  }
};
const exportSuperadminPlatformDashboard = async (req, res, next) => {
  try {
    const artifact = await exportService.preparePlatformFinanceExport(req.query);
    res.setHeader('Content-Type', artifact.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${artifact.filename}"`);
    await artifact.workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    next(error);
  }
};
const getFinanceExportStatus = async (req, res, next) => {
  try {
    res.json({
      success: true,
      data: await exportService.getFinanceExportStatus({ jobId: req.params.jobId, user: req.user }),
    });
  } catch (error) {
    next(error);
  }
};
// Compatibility for callers of the historical module; workers use the service directly.
module.exports = {
  getEventFinanceDashboard,
  getOwnerFinanceDashboard,
  getSuperadminFinanceDashboard,
  getSuperadminPlatformDashboard,
  exportOwnerFinanceDashboard,
  exportSuperadminFinanceDashboard,
  exportSuperadminPlatformDashboard,
  getFinanceExportStatus,
  getFinanceReport: reportService.getFinanceReport,
};
