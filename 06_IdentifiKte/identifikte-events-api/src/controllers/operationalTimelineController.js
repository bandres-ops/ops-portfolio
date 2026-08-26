const { tenantStore } = require('../middleware/tenantContext');
const { listOperationalTimeline } = require('../services/operationalTimelineService');

const getOperationalTimeline = async (req, res, next) => {
  try {
    const organizationId = tenantStore.getStore()?.organizationId || req.user?.organizationId;
    const data = await listOperationalTimeline({ organizationId, eventId: req.params.eventId, filters: req.query });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

module.exports = { getOperationalTimeline };
