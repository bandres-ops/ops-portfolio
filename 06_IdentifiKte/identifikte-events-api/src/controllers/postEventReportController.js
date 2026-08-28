const { tenantStore } = require('../middleware/tenantContext');
const { AppError } = require('../middleware/errorHandler');
const reportService = require('../services/postEventReportContractService');

const organizationIdFromRequest = (req) => tenantStore.getStore()?.organizationId || req.user?.organizationId;

const getContract = async (req) => {
  const contract = await reportService.getPostEventReportContract({
    organizationId: organizationIdFromRequest(req),
    eventId: req.params.eventId,
  });
  if (!contract) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
  return contract;
};

const getPostEventReportPreview = async (req, res, next) => {
  try {
    res.json({ success: true, data: { report: await getContract(req) } });
  } catch (error) {
    next(error);
  }
};

const getPostEventReportReadiness = async (req, res, next) => {
  try {
    const report = await getContract(req);
    res.json({
      success: true,
      data: {
        schemaVersion: report.schemaVersion,
        eventId: report.event.id,
        readiness: report.readiness,
        dataQuality: report.dataQuality,
        sourceCutoffAt: report.sourceCutoffAt,
        operationalSummarySnapshotId: report.operations?.snapshotId || null,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getPostEventReportPreview, getPostEventReportReadiness };
