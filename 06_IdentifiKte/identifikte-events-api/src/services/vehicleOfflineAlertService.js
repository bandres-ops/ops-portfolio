const { EventEmitter } = require('node:events');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { hasFeature, createFeatureUnavailableError } = require('./billing/featureEntitlementService');

const RULE_TYPE = 'VEHICLE_OFFLINE';
const STOP_RULE_TYPE = 'VEHICLE_STOPPED';
const ROUTE_DEVIATION_TYPE = 'ROUTE_DEVIATION';
const CHECKPOINT_RULE_TYPE = 'VEHICLE_CHECKPOINT_REACHED';
const DESTINATION_RULE_TYPE = 'VEHICLE_DESTINATION_REACHED';
const RULE_TYPES = Object.freeze([RULE_TYPE, STOP_RULE_TYPE, ROUTE_DEVIATION_TYPE, CHECKPOINT_RULE_TYPE, DESTINATION_RULE_TYPE]);
const ALLOWED_THRESHOLDS = Object.freeze([300, 600, 900, 1800, 3600]);
const DEFAULT_THRESHOLD_SECONDS = 600;
const DEFAULT_STOP_THRESHOLD_SECONDS = 900;
const ALLOWED_SEVERITIES = Object.freeze(['WARNING', 'CRITICAL']);
const vehicleOfflineAlertEvents = new EventEmitter();

const defaultThreshold = (type) => type === STOP_RULE_TYPE ? DEFAULT_STOP_THRESHOLD_SECONDS : DEFAULT_THRESHOLD_SECONDS;
const serializeRule = (row, type = RULE_TYPE) => ({
  id: row?.id || null,
  type,
  enabled: row?.enabled === true,
  thresholdSeconds: [CHECKPOINT_RULE_TYPE, DESTINATION_RULE_TYPE].includes(type) ? 0 : Number(row?.threshold_seconds || defaultThreshold(type)),
  thresholdMinutes: [CHECKPOINT_RULE_TYPE, DESTINATION_RULE_TYPE].includes(type) ? 0 : Math.floor(Number(row?.threshold_seconds || defaultThreshold(type)) / 60),
  severity: row?.severity || ([CHECKPOINT_RULE_TYPE, DESTINATION_RULE_TYPE].includes(type) ? 'INFO' : 'WARNING'),
  updatedAt: row?.updated_at || null,
  ...(type === 'ROUTE_DEVIATION' ? { config: row?.config || { distanceMeters: 100, durationSeconds: 60 } } : {}),
});

const validateRuleInput = (input = {}, type = RULE_TYPE) => {
  if ([CHECKPOINT_RULE_TYPE, DESTINATION_RULE_TYPE].includes(type)) {
    const severity = String(input.severity || 'INFO').toUpperCase();
    if (!['INFO', 'WARNING', 'CRITICAL'].includes(severity)) throw new AppError('La severidad no es válida.', 400, 'INVALID_VEHICLE_ALERT_SEVERITY');
    return { enabled: input.enabled === true, thresholdSeconds: 0, severity };
  }
  if (type === ROUTE_DEVIATION_TYPE) {
    const severity = String(input.severity || 'WARNING').toUpperCase();
    if (!ALLOWED_SEVERITIES.includes(severity)) throw new AppError('La severidad no es válida.', 400, 'INVALID_VEHICLE_ALERT_SEVERITY');
    return { enabled: input.enabled === true, thresholdSeconds: DEFAULT_STOP_THRESHOLD_SECONDS, severity };
  }
  const thresholdSeconds = Number(input.thresholdSeconds ?? Number(input.thresholdMinutes) * 60);
  if (!ALLOWED_THRESHOLDS.includes(thresholdSeconds)) throw new AppError('El umbral debe ser 5, 10, 15, 30 o 60 minutos.', 400, 'INVALID_VEHICLE_ALERT_THRESHOLD');
  const severity = String(input.severity || 'WARNING').toUpperCase();
  if (!ALLOWED_SEVERITIES.includes(severity)) throw new AppError('La severidad no es válida.', 400, 'INVALID_VEHICLE_ALERT_SEVERITY');
  return { enabled: input.enabled === true, thresholdSeconds, severity };
};

const getVehicleAlertRule = ({ organizationId, eventId, type = RULE_TYPE }) => db.withTenantTransaction(organizationId, async (client) => {
  if (!RULE_TYPES.includes(type)) throw new AppError('Tipo de alerta de vehículo no válido.', 400, 'INVALID_VEHICLE_ALERT_TYPE');
  const result = await client.query(`SELECT id, enabled, threshold_seconds, severity, config, updated_at
    FROM vehicle_route_alert_rules
   WHERE organization_id = $1 AND event_id = $2 AND type = $3
   LIMIT 1`, [organizationId, eventId, type]);
  return { rule: serializeRule(result.rows[0], type) };
});

const saveVehicleAlertRule = ({ organizationId, eventId, actorId, input, type = RULE_TYPE }) => db.withTenantTransaction(organizationId, async (client) => {
  if (!RULE_TYPES.includes(type)) throw new AppError('Tipo de alerta de vehículo no válido.', 400, 'INVALID_VEHICLE_ALERT_TYPE');
  const values = validateRuleInput(input, type);
  if (values.enabled && !(await hasFeature(organizationId, eventId, 'GPS_TRACKING', client))) {
    throw createFeatureUnavailableError('GPS_TRACKING');
  }
  if (values.enabled && [CHECKPOINT_RULE_TYPE, DESTINATION_RULE_TYPE].includes(type) && !(await hasFeature(organizationId, eventId, 'CHECKPOINTS', client))) {
    throw createFeatureUnavailableError('CHECKPOINTS');
  }
  const config = type === 'ROUTE_DEVIATION' ? (() => {
    const distanceMeters = Number(input.distanceMeters ?? input.config?.distanceMeters ?? 100);
    const durationSeconds = Number(input.durationSeconds ?? input.config?.durationSeconds ?? 60);
    if (![50, 100, 150, 250, 500].includes(distanceMeters)) throw new AppError('La distancia permitida no es válida.', 400, 'INVALID_ROUTE_DEVIATION_DISTANCE');
    if (![30, 60, 120, 300].includes(durationSeconds)) throw new AppError('La duración de confirmación no es válida.', 400, 'INVALID_ROUTE_DEVIATION_DURATION');
    return { distanceMeters, durationSeconds };
  })() : {};
  const result = await client.query(`
    INSERT INTO vehicle_route_alert_rules
      (organization_id, event_id, type, enabled, threshold_seconds, severity, config, created_by, updated_by)
    VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $8)
    ON CONFLICT (event_id, type) DO UPDATE SET
      enabled = EXCLUDED.enabled,
      threshold_seconds = EXCLUDED.threshold_seconds,
      severity = EXCLUDED.severity,
      config = EXCLUDED.config,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW()
    RETURNING id, enabled, threshold_seconds, severity, updated_at`,
  [organizationId, eventId, type, values.enabled, values.thresholdSeconds, values.severity, JSON.stringify(config), actorId]);
  return { rule: serializeRule(result.rows[0], type) };
});

const getVehicleOfflineAlertRule = (args) => getVehicleAlertRule({ ...args, type: RULE_TYPE });
const saveVehicleOfflineAlertRule = (args) => saveVehicleAlertRule({ ...args, type: RULE_TYPE });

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
           AND ia.metadata->>'ruleType' IN ($1, $2)
           AND ia.status IN ('OPEN', 'ACKNOWLEDGED')
           AND (v.status <> 'ACTIVE' OR v.tracker_mode <> 'STAFF_PHONE'
                OR (ia.metadata->>'ruleType' = $1 AND s.tracking_status IS DISTINCT FROM 'OFFLINE')
                OR (ia.metadata->>'ruleType' = $2 AND NOT EXISTS (SELECT 1 FROM vehicle_stops active_stop WHERE active_stop.id::text = ia.metadata->>'stopId' AND active_stop.vehicle_id = v.id AND active_stop.ended_at IS NULL))
                OR e.status IN ('finished', 'cancelled', 'archived'))
        RETURNING ia.id, ia.event_id, ia.organization_id, ia.source_id`, [RULE_TYPE, STOP_RULE_TYPE]);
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
      const stopCandidates = (await client.query(`
        SELECT v.id AS vehicle_id, v.organization_id, v.event_id, v.name AS vehicle_name,
               v.route_id, r.name AS route_name, stops.id AS stop_id, stops.started_at,
               rule.id AS rule_id, rule.threshold_seconds, rule.severity
          FROM vehicle_route_alert_rules rule
          JOIN vehicles v ON v.organization_id = rule.organization_id AND v.event_id = rule.event_id
          JOIN vehicle_stops stops ON stops.vehicle_id = v.id AND stops.organization_id = v.organization_id AND stops.event_id = v.event_id AND stops.ended_at IS NULL
          JOIN events_base e ON e.id = v.event_id AND e.organization_id = v.organization_id
          LEFT JOIN routes r ON r.id = v.route_id AND r.organization_id = v.organization_id AND r.event_id = v.event_id
         WHERE rule.type = $1 AND rule.enabled = TRUE
           AND v.status = 'ACTIVE' AND v.archived_at IS NULL
           AND v.tracker_mode = 'STAFF_PHONE'
           AND e.deleted_at IS NULL AND e.status NOT IN ('finished', 'cancelled', 'archived')
           AND NOW() >= stops.started_at + make_interval(secs => rule.threshold_seconds)`, [STOP_RULE_TYPE])).rows;
      for (const row of stopCandidates) {
        const idempotencyKey = `vehicle-stopped-alert:${row.vehicle_id}:${row.stop_id}:${row.rule_id}`;
        const thresholdMinutes = Math.floor(Number(row.threshold_seconds) / 60);
        const routeSuffix = row.route_name ? ` · ${row.route_name}` : '';
        const inserted = await client.query(`
          INSERT INTO internal_alerts
            (organization_id, event_id, idempotency_key, source_type, source_id, audience, severity, title, message, metadata)
          VALUES ($1, $2, $3, 'vehicle', $4, 'admins', $5, 'Vehículo detenido', $6, $7::jsonb)
          ON CONFLICT (organization_id, idempotency_key) DO NOTHING
          RETURNING id`, [
          row.organization_id, row.event_id, idempotencyKey, row.vehicle_id, row.severity,
          `${row.vehicle_name}${routeSuffix} lleva ${thresholdMinutes} minutos detenido.`,
          JSON.stringify({ ruleType: STOP_RULE_TYPE, stopId: row.stop_id, vehicleId: row.vehicle_id, thresholdMinutes, startedAt: row.started_at, routeId: row.route_id || null }),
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
  DEFAULT_STOP_THRESHOLD_SECONDS,
  ALLOWED_SEVERITIES,
  RULE_TYPES,
  STOP_RULE_TYPE,
  ROUTE_DEVIATION_TYPE,
  CHECKPOINT_RULE_TYPE,
  DESTINATION_RULE_TYPE,
  serializeRule,
  validateRuleInput,
  getVehicleOfflineAlertRule,
  saveVehicleOfflineAlertRule,
  getVehicleAlertRule,
  saveVehicleAlertRule,
  reconcileVehicleOfflineAlerts,
  vehicleOfflineAlertEvents,
};
