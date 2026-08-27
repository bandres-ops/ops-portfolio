const { tenantStore } = require('../middleware/tenantContext');
const { AppError } = require('../middleware/errorHandler');
const db = require('../config/database');
const { getStaffAnalytics } = require('../services/staffOperationalAnalyticsService');
const { getGpsAnalytics } = require('../services/staffGpsAnalyticsService');
const { getCheckpointAnalytics } = require('../services/checkpointOperationalAnalyticsService');
const { getRouteAnalytics } = require('../services/routeOperationalAnalyticsService');
const { getVehicleAnalytics } = require('../services/vehicleOperationalAnalyticsService');
const { getIncidentAnalytics } = require('../services/incidentOperationalAnalyticsService');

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

const loadEventContext = (organizationId, eventId) => db.withTenantTransaction(organizationId, (client) => client.query(
  `SELECT id, name, status, start_date, end_date, created_at
     FROM events_base
    WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
    LIMIT 1`,
  [eventId, organizationId]
).then((result) => result.rows[0] || null));

const isUpcomingEvent = (event, now = new Date()) => {
  if (!event) return false;
  const terminalStatuses = new Set(['FINISHED', 'COMPLETED', 'CANCELLED', 'ARCHIVED']);
  const start = event.start_date ? new Date(event.start_date) : null;
  return !terminalStatuses.has(String(event.status || '').toUpperCase())
    && start && !Number.isNaN(start.getTime()) && start > now;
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
const getRouteOperationalAnalytics = async (req, res, next) => {
  try { const data = requireAnalyticsData(await getRouteAnalytics({ organizationId: organizationIdFromRequest(req), eventId: req.params.eventId })); res.json({ success: true, data: { summary: data.summary, window: data.window, routes: paginate(data.routes, req) } }); } catch (error) { next(error); }
};
const getVehicleOperationalAnalytics = async (req, res, next) => {
  try { const data = requireAnalyticsData(await getVehicleAnalytics({ organizationId: organizationIdFromRequest(req), eventId: req.params.eventId })); res.json({ success: true, data: { summary: data.summary, window: data.window, vehicles: paginate(data.vehicles, req) } }); } catch (error) { next(error); }
};
const getIncidentOperationalAnalytics = async (req, res, next) => {
  try { const data = requireAnalyticsData(await getIncidentAnalytics({ organizationId: organizationIdFromRequest(req), eventId: req.params.eventId })); res.json({ success: true, data: { summary: data.summary, window: data.window, incidents: paginate(data.incidents, req) } }); } catch (error) { next(error); }
};

const getOperationalAnalyticsSummary = async (req, res, next) => {
  try {
    const organizationId = organizationIdFromRequest(req);
    const event = await loadEventContext(organizationId, req.params.eventId);
    requireAnalyticsData(event);
    if (isUpcomingEvent(event)) {
      return res.json({
        success: true,
        data: {
          state: 'UPCOMING',
          event,
          message: 'Las métricas operativas estarán disponibles cuando comience la operación del evento.',
        },
      });
    }
    const [staff, gps, checkpoints, routes, vehicles, incidents] = await Promise.all([
      getStaffAnalytics({ organizationId, eventId: req.params.eventId }),
      getGpsAnalytics({ organizationId, eventId: req.params.eventId }),
      getCheckpointAnalytics({ organizationId, eventId: req.params.eventId }),
      getRouteAnalytics({ organizationId, eventId: req.params.eventId }),
      getVehicleAnalytics({ organizationId, eventId: req.params.eventId }),
      getIncidentAnalytics({ organizationId, eventId: req.params.eventId }),
    ]);
    requireAnalyticsData(staff); requireAnalyticsData(gps); requireAnalyticsData(checkpoints); requireAnalyticsData(routes); requireAnalyticsData(vehicles); requireAnalyticsData(incidents);
    res.json({ success: true, data: { state: staff.window.status, event, window: staff.window, staff: staff.summary, gps: gps.summary, checkpoints: checkpoints.summary, routes: routes.summary, vehicles: vehicles.summary, incidents: incidents.summary } });
  } catch (error) { next(error); }
};

module.exports = { getStaffOperationalAnalytics, getGpsOperationalAnalytics, getCheckpointOperationalAnalytics, getRouteOperationalAnalytics, getVehicleOperationalAnalytics, getIncidentOperationalAnalytics, getOperationalAnalyticsSummary };
