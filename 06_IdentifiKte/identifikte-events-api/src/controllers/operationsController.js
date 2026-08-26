const db = require('../config/database');
const eventSettingsRepository = require('../repositories/EventSettingsRepository');
const { tenantStore } = require('../middleware/tenantContext');

const getOperationsOverview = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const organizationId = tenantStore.getStore()?.organizationId || req.user?.organizationId;

    const data = await db.withTenantTransaction(organizationId, async (client) => {
      const eventResult = await client.query(`
        SELECT id, name, status, start_date, end_date, location
          FROM events
         WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
         LIMIT 1`, [eventId, organizationId]);
      const event = eventResult.rows[0];
      if (!event) {
        const error = new Error('Evento no encontrado');
        error.statusCode = 404;
        error.code = 'NOT_FOUND';
        throw error;
      }

      const [staffResult, checkpointResult, alertResult, recentAlertsResult, incidentSummaryResult, incidentPreviewResult, activityResult, checkpoints] = await Promise.all([
        client.query(`
          SELECT
            COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE COALESCE(loc.timestamp, s.last_active) >= NOW() - INTERVAL '2 minutes')::int AS live,
            COUNT(*) FILTER (WHERE COALESCE(loc.timestamp, s.last_active) < NOW() - INTERVAL '2 minutes'
              AND COALESCE(loc.timestamp, s.last_active) >= NOW() - INTERVAL '15 minutes')::int AS stale,
            COUNT(*) FILTER (WHERE st.tracking_active = FALSE OR COALESCE(loc.timestamp, s.last_active) < NOW() - INTERVAL '15 minutes')::int AS lost,
            COUNT(*) FILTER (WHERE loc.timestamp IS NULL AND s.last_active IS NULL)::int AS not_started,
            COUNT(*) FILTER (WHERE ps.state = 'ONLINE')::int AS presence_online,
            COUNT(*) FILTER (WHERE ps.state = 'OFFLINE')::int AS presence_offline,
            COUNT(*) FILTER (WHERE ps.state IS NULL OR ps.state = 'NEVER_SEEN')::int AS presence_never_seen
            FROM staff s
            LEFT JOIN staff_tracking_state st
              ON st.staff_id = s.id AND st.event_id = s.event_id AND st.organization_id = s.organization_id
            LEFT JOIN staff_presence_state ps
              ON ps.staff_id = s.id AND ps.event_id = s.event_id AND ps.organization_id = s.organization_id
            LEFT JOIN LATERAL (
              SELECT sl.timestamp
                FROM staff_locations sl
               WHERE sl.staff_id = s.id AND sl.event_id = s.event_id AND sl.organization_id = s.organization_id
               ORDER BY sl.timestamp DESC
               LIMIT 1
            ) loc ON TRUE
           WHERE s.organization_id = $1 AND s.event_id = $2 AND s.status = 'active'`, [organizationId, eventId]),
        client.query(`
          SELECT
            COUNT(*)::int AS total,
            COUNT(DISTINCT checkpoint_id)::int AS visited,
            COUNT(*)::int AS visits
            FROM checkpoint_visits
           WHERE organization_id = $1 AND event_id = $2`, [organizationId, eventId]),
        client.query(`
          SELECT
            COUNT(*) FILTER (WHERE status = 'OPEN')::int AS open,
            COUNT(*) FILTER (WHERE status = 'OPEN' AND severity = 'CRITICAL')::int AS critical,
            COUNT(*) FILTER (WHERE status = 'ACKNOWLEDGED')::int AS acknowledged
            FROM internal_alerts
           WHERE organization_id = $1 AND event_id = $2`, [organizationId, eventId]),
        client.query(`
          SELECT id, severity, status, title, message, created_at
            FROM internal_alerts
           WHERE organization_id = $1 AND event_id = $2
           ORDER BY created_at DESC
           LIMIT 5`, [organizationId, eventId]),
        client.query(`
          SELECT
            COUNT(*) FILTER (WHERE status = 'OPEN')::int AS open,
            COUNT(*) FILTER (WHERE status = 'IN_PROGRESS')::int AS in_progress,
            COUNT(*) FILTER (WHERE status IN ('OPEN', 'IN_PROGRESS') AND severity = 'CRITICAL')::int AS critical
            FROM incidents
           WHERE organization_id = $1 AND event_id = $2`, [organizationId, eventId]),
        client.query(`
          SELECT i.id, i.type, i.severity, i.status, i.title, i.occurred_at,
                 s.full_name AS assigned_staff_name
            FROM incidents i
            LEFT JOIN staff s ON s.id = i.assigned_staff_id AND s.organization_id = i.organization_id
           WHERE i.organization_id = $1 AND i.event_id = $2 AND i.status IN ('OPEN', 'IN_PROGRESS')
           ORDER BY CASE i.severity WHEN 'CRITICAL' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END,
                    i.occurred_at DESC
           LIMIT 5`, [organizationId, eventId]),
        client.query(`
          SELECT oe.id, oe.type, oe.occurred_at, oe.actor_staff_id, oe.checkpoint_id,
                 oe.metadata, s.full_name AS staff_name
            FROM operational_events oe
            LEFT JOIN staff s ON s.id = oe.actor_staff_id AND s.organization_id = oe.organization_id
           WHERE oe.organization_id = $1 AND oe.event_id = $2
           ORDER BY oe.occurred_at DESC
           LIMIT 8`, [organizationId, eventId]),
        eventSettingsRepository.getCheckpoints(client, eventId),
      ]);

      return {
        event,
        staff: staffResult.rows[0] || { total: 0, live: 0, stale: 0, lost: 0, not_started: 0 },
        checkpoints: {
          total: Array.isArray(checkpoints?.checkpoints) ? checkpoints.checkpoints.length : 0,
          visited: checkpointResult.rows[0]?.visited || 0,
          visits: checkpointResult.rows[0]?.visits || 0,
        },
        alerts: {
          ...(alertResult.rows[0] || { open: 0, critical: 0, acknowledged: 0 }),
          recent: recentAlertsResult.rows,
        },
        incidents: {
          ...(incidentSummaryResult.rows[0] || { open: 0, in_progress: 0, critical: 0 }),
          recent: incidentPreviewResult.rows,
        },
        recentActivity: activityResult.rows,
      };
    });

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

module.exports = { getOperationsOverview };
