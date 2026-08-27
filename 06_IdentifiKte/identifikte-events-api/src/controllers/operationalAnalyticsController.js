const { tenantStore } = require('../middleware/tenantContext');
const { AppError } = require('../middleware/errorHandler');
const { getStaffAnalytics } = require('../services/staffOperationalAnalyticsService');
const { getGpsAnalytics } = require('../services/staffGpsAnalyticsService');
const { getCheckpointAnalytics } = require('../services/checkpointOperationalAnalyticsService');

const organizationIdFromRequest = (req) => tenantStore.getStore()?.organizationId || req.user?.organizationId;
const requireAnalyticsData = (data) => {
  if (!data) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
  return data;
};
const paginate = (items, req) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 250);
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  return { items: items.slice(offset, offset + limit), limit, offset, total: items.length, hasMore: offset + limit < items.length };
};

const getStaffOperationalAnalytics = async (req, res, next) => {
  try {
    const data = requireAnalyticsData(await getStaffAnalytics({ organizationId: organizationIdFromRequest(req), eventId: req.params.eventId }));
    const page = paginate(data.staff, req);
    res.json({ success: true, data: { summary: data.summary, window: data.window, staff: page } });
  } catch (error) { next(error); }
};

const getGpsOperationalAnalytics = async (req, res, next) => {
  try {
    const data = requireAnalyticsData(await getGpsAnalytics({ organizationId: organizationIdFromRequest(req), eventId: req.params.eventId }));
    const page = paginate(data.staff, req);
    res.json({ success: true, data: { summary: data.summary, window: data.window, staff: page } });
  } catch (error) { next(error); }
};

const getCheckpointOperationalAnalytics = async (req, res, next) => {
  try {
    const data = requireAnalyticsData(await getCheckpointAnalytics({ organizationId: organizationIdFromRequest(req), eventId: req.params.eventId }));
    const page = paginate(data.checkpoints, req);
    res.json({ success: true, data: { summary: data.summary, window: data.window, checkpoints: page } });
  } catch (error) { next(error); }
};

const getOperationalAnalyticsSummary = async (req, res, next) => {
  try {
    const organizationId = organizationIdFromRequest(req);
    const [staff, gps, checkpoints] = await Promise.all([
      getStaffAnalytics({ organizationId, eventId: req.params.eventId }),
      getGpsAnalytics({ organizationId, eventId: req.params.eventId }),
      getCheckpointAnalytics({ organizationId, eventId: req.params.eventId }),
    ]);
    requireAnalyticsData(staff); requireAnalyticsData(gps); requireAnalyticsData(checkpoints);
    res.json({ success: true, data: { window: staff.window, staff: staff.summary, gps: gps.summary, checkpoints: checkpoints.summary } });
  } catch (error) { next(error); }
};

module.exports = { getStaffOperationalAnalytics, getGpsOperationalAnalytics, getCheckpointOperationalAnalytics, getOperationalAnalyticsSummary };
