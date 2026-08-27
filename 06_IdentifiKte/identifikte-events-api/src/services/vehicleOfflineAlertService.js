const { EventEmitter } = require('node:events');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const RULE_TYPE = 'VEHICLE_OFFLINE';
const ALLOWED_THRESHOLDS = Object.freeze([300, 600, 900, 1800, 3600]);
const DEFAULT_THRESHOLD_SECONDS = 600;
const ALLOWED_SEVERITIES = Object.freeze(['WARNING', 'CRITICAL']);
const vehicleOfflineAlertEvents = new EventEmitter();

const serializeRule = (row) => ({
  id: row?.id || null,
  type: RULE_TYPE,
  enabled: row?.enabled === true,
  thresholdSeconds: Number(row?.threshold_seconds || DEFAULT_THRESHOLD_SECONDS),
  thresholdMinutes: Math.floor(Number(row?.threshold_seconds || DEFAULT_THRESHOLD_SECONDS) / 60),
  severity: row?.severity || 'WARNING',
  updatedAt: row?.updated_at || null,
});

const validateRuleInput = (input = {}) => {
  const thresholdSeconds = Number(input.thresholdSeconds ?? Number(input.thresholdMinutes) * 60);
  if (!ALLOWED_THRESHOLDS.includes(thresholdSeconds)) throw new AppError('El umbral debe ser 5, 10, 15, 30 o 60 minutos.', 400, 'INVALID_VEHICLE_ALERT_THRESHOLD');
  const severity = String(input.severity || 'WARNING').toUpperCase();
  if (!ALLOWED_SEVERITIES.includes(severity)) throw new AppError('La severidad no es válida.', 400, 'INVALID_VEHICLE_ALERT_SEVERITY');
  return { enabled: input.enabled === true, thresholdSeconds, severity };
};

const getVehicleOfflineAlertRule = ({ organizationId, eventId }) => db.withTenantTransaction(organizationId, async (client) => {
  const result = await client.query(`SELECT id, enabled, threshold_seconds, severity, updated_at
    FROM vehicle_route_alert_rules
   WHERE organization_id = $1 AND event_id = $2 AND type = $3
   LIMIT 1`, [organizationId, eventId, RULE_TYPE]);
  return { rule: serializeRule(result.rows[0]) };
});

const saveVehicleOfflineAlertRule = ({ organizationId, eventId, actorId, input }) => db.withTenantTransaction(organizationId, async (client) => {
  const values = validateRuleInput(input);
  const result = await client.query(`
    INSERT INTO vehicle_route_alert_rules
      (organization_id, event_id, type, enabled, threshold_seconds, severity, created_by, updated_by)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
    ON CONFLICT (event_id, type) DO UPDATE SET
      enabled = EXCLUDED.enabled,
      threshold_seconds = EXCLUDED.threshold_seconds,
      severity = EXCLUDED.severity,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW()
    RETURNING id, enabled, threshold_seconds, severity, updated_at`,
  [organizationId, eventId, RULE_TYPE, values.enabled, values.thresholdSeconds, values.severity, actorId]);
  return { rule: serializeRule(result.rows[0]) };
});

const emitTransitions = (transitions) => transitions.forEach((transition) => vehicleOfflineAlertEvents.emit('transition', transition));

const reconcileVehicleOfflineAlerts = async () => {
  const transitions = await db.withGlobalTransaction(
    { actor: { type: 'worker', name: 'vehicle-offline-alerts' }, reason: 'reconcile-vehicle-offline-alerts' },
    async (client) => {
      const emitted = [];
      const recovered = await client.query(`
        UPDATE internal_alerts ia
           SET status = 'RESOLVED', resolved_at = COALESCE(ia.resolved_at, NOW()),
               resolution_note = COALESCE(ia.resolution_note, 'El vehículo volvió a reportar o dejó de estar operativo.'),
               updated_at = NOW()
          FROM vehicles v
          LEFT JOIN vehicle_tracking_state s ON s.vehicle_id = v.id
          JOIN events_base e ON e.id = v.event_id AND e.organization_id = v.organization_id
         WHERE ia.organization_id = v.organization_id
           AND ia.event_id = v.event_id
           AND ia.source_type = 'vehicle'
           AND ia.source_id = v.id::text
           AND ia.metadata->>'ruleType' = $1
           AND ia.status IN ('OPEN', 'ACKNOWLEDGED')
           AND (v.status <> 'ACTIVE' OR v.tracker_mode <> 'STAFF_PHONE'
                OR s.tracking_status IS DISTINCT FROM 'OFFLINE'
                OR e.status IN ('finished', 'cancelled', 'archived'))
        RETURNING ia.id, ia.event_id, ia.organization_id, ia.source_id`, [RULE_TYPE]);
      recovered.rows.forEach((row) => emitted.push({ eventId: row.event_id, alertId: row.id, vehicleId: row.source_id, type: 'resolved' }));

      const candidates = (await client.query(`
        SELECT v.id AS vehicle_id, v.organization_id, v.event_id, v.name AS vehicle_name,
               v.route_id, r.name AS route_name, s.offline_since, s.offline_occurrence_id,
               rule.threshold_seconds, rule.severity
          FROM vehicle_route_alert_rules rule
          JOIN vehicles v ON v.organization_id = rule.organization_id AND v.event_id = rule.event_id
          JOIN vehicle_tracking_state s ON s.vehicle_id = v.id AND s.organization_id = v.organization_id AND s.event_id = v.event_id
          JOIN events_base e ON e.id = v.event_id AND e.organization_id = v.organization_id
          LEFT JOIN routes r ON r.id = v.route_id AND r.organization_id = v.organization_id AND r.event_id = v.event_id
         WHERE rule.type = $1 AND rule.enabled = TRUE
           AND v.status = 'ACTIVE' AND v.archived_at IS NULL
           AND v.tracker_mode = 'STAFF_PHONE'
           AND s.tracking_status = 'OFFLINE' AND s.offline_since IS NOT NULL
           AND s.offline_occurrence_id IS NOT NULL
           AND e.deleted_at IS NULL AND e.status NOT IN ('finished', 'cancelled', 'archived')
           AND NOW() >= s.offline_since + make_interval(secs => rule.threshold_seconds)`, [RULE_TYPE])).rows;

      for (const row of candidates) {
        const occurrenceId = String(row.offline_occurrence_id);
        const idempotencyKey = `vehicle-offline-alert:${row.vehicle_id}:${occurrenceId}`;
        const thresholdMinutes = Math.floor(Number(row.threshold_seconds) / 60);
        const routeSuffix = row.route_name ? ` · ${row.route_name}` : '';
        const inserted = await client.query(`
          INSERT INTO internal_alerts
            (organization_id, event_id, idempotency_key, source_type, source_id, audience, severity, title, message, metadata)
          VALUES ($1, $2, $3, 'vehicle', $4, 'admins', $5, 'Vehículo sin señal', $6, $7::jsonb)
          ON CONFLICT (organization_id, idempotency_key) DO NOTHING
          RETURNING id`, [
          row.organization_id, row.event_id, idempotencyKey, row.vehicle_id, row.severity,
          `${row.vehicle_name} lleva ${thresholdMinutes} minutos sin reportar ubicación${routeSuffix}.`,
          JSON.stringify({ ruleType: RULE_TYPE, occurrenceId, vehicleId: row.vehicle_id, thresholdMinutes, offlineSince: row.offline_since }),
        ]);
        if (inserted.rows[0]) emitted.push({ eventId: row.event_id, alertId: inserted.rows[0].id, vehicleId: row.vehicle_id, type: 'created' });
      }
      return emitted;
    },
  );
  emitTransitions(transitions);
  return transitions;
};

module.exports = {
  RULE_TYPE,
  ALLOWED_THRESHOLDS,
  DEFAULT_THRESHOLD_SECONDS,
  ALLOWED_SEVERITIES,
  serializeRule,
  validateRuleInput,
  getVehicleOfflineAlertRule,
  saveVehicleOfflineAlertRule,
  reconcileVehicleOfflineAlerts,
  vehicleOfflineAlertEvents,
};
