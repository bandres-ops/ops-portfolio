const { tenantStore } = require('../middleware/tenantContext');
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

module.exports = { getWorkflow };
