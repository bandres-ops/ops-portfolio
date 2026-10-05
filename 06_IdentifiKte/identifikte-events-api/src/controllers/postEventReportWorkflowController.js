const { tenantStore } = require('../middleware/tenantContext');
const { AppError } = require('../middleware/errorHandler');
const workflowService = require('../services/postEventReportWorkflowService');

const organizationIdFromRequest = (req) => tenantStore.getStore()?.organizationId || req.user?.organizationId;

const getWorkflow = async (req, res, next) => {
  try {
    const workflow = await workflowService.getWorkflow(organizationIdFromRequest(req), req.params.eventId);
    res.json({ success: true, data: { workflow } });
  } catch (error) {
    next(error);
  }
};

const retryWorkflow = async (req, res, next) => {
  try {
    const workflow = await workflowService.retryFailedWorkflow(organizationIdFromRequest(req), req.params.eventId);
    if (!workflow) {
      throw new AppError('No hay una generación fallida para reintentar', 409, 'POST_EVENT_REPORT_NOT_RETRYABLE');
    }
    res.status(202).json({ success: true, data: { workflow } });
  } catch (error) {
    next(error);
  }
};

module.exports = { getWorkflow, retryWorkflow };
