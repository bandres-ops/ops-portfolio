const { AppError } = require('../middleware/errorHandler');

const SCOPES = Object.freeze({ GLOBAL: 'global', ORGANIZATION: 'organization', EVENT: 'event' });

const loadActiveControls = async (client, { organizationId = null, eventId = null } = {}) => {
  const result = await client.query(
    `SELECT * FROM emergency_controls
     WHERE active = TRUE
       AND (scope = 'global'
         OR (scope = 'organization' AND organization_id = $1)
         OR (scope = 'event' AND event_id = $2))
     ORDER BY CASE scope WHEN 'global' THEN 1 WHEN 'organization' THEN 2 ELSE 3 END`,
    [organizationId, eventId]
  );
  return result.rows;
};

const buildEmergencyState = (controls = []) => controls.reduce((state, control) => ({
  ...state,
  pauseCheckouts: state.pauseCheckouts || Boolean(control.pause_checkouts),
  pauseSales: state.pauseSales || Boolean(control.pause_sales),
  pauseRegistrations: state.pauseRegistrations || Boolean(control.pause_registrations),
  pauseManualOperations: state.pauseManualOperations || Boolean(control.pause_manual_operations),
  controls: [...state.controls, control],
}), {
  pauseCheckouts: false,
  pauseSales: false,
  pauseRegistrations: false,
  pauseManualOperations: false,
  controls: [],
});

const getEmergencyState = async (client, context) => buildEmergencyState(await loadActiveControls(client, context));

const assertPublicRegistrationAllowed = async (client, context) => {
  const state = await getEmergencyState(client, context);
  if (state.pauseCheckouts || state.pauseSales || state.pauseRegistrations) {
    throw new AppError('Las nuevas ventas y registros están temporalmente pausados.', 503, 'EMERGENCY_SALES_PAUSED');
  }
  return state;
};

const assertManualOperationsAllowed = async (client, context) => {
  const state = await getEmergencyState(client, context);
  if (state.pauseManualOperations) {
    throw new AppError('Las operaciones manuales están temporalmente pausadas.', 503, 'EMERGENCY_MANUAL_OPERATIONS_PAUSED');
  }
  return state;
};

const createControl = async (client, { scope, organizationId = null, eventId = null, flags, reason, actorId }) => {
  if (!reason || String(reason).trim().length < 5) throw new AppError('El motivo es obligatorio.', 400, 'EMERGENCY_REASON_REQUIRED');
  if (!actorId) throw new AppError('Actor requerido.', 401, 'UNAUTHORIZED');
  await client.query('BEGIN');
  try {
    if (scope === SCOPES.EVENT) await client.query('SELECT id FROM events_base WHERE id = $1 FOR UPDATE', [eventId]);
    if (scope === SCOPES.ORGANIZATION) await client.query('SELECT id FROM organizations WHERE id = $1 FOR UPDATE', [organizationId]);
    const result = await client.query(
      `INSERT INTO emergency_controls
       (scope, organization_id, event_id, pause_checkouts, pause_sales, pause_registrations,
        pause_manual_operations, reason, activated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [scope, organizationId, eventId, Boolean(flags.pauseCheckouts), Boolean(flags.pauseSales), Boolean(flags.pauseRegistrations), Boolean(flags.pauseManualOperations), String(reason).trim(), actorId]
    );
    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* preserve original error */ }
    if (error?.code === '23505') throw new AppError('Ya existe un control de emergencia activo para este alcance.', 409, 'EMERGENCY_ALREADY_ACTIVE');
    throw error;
  }
};

const revokeControl = async (client, { id, reason, actorId, scope = null, organizationId = null, eventId = null }) => {
  if (!reason || String(reason).trim().length < 5) throw new AppError('El motivo de reversión es obligatorio.', 400, 'EMERGENCY_REASON_REQUIRED');
  const scopeClause = scope === SCOPES.ORGANIZATION ? ' AND scope = $4 AND organization_id = $5'
    : scope === SCOPES.EVENT ? ' AND scope = $4 AND event_id = $5' : '';
  const params = scope === SCOPES.ORGANIZATION
    ? [id, actorId, String(reason).trim(), scope, organizationId]
    : scope === SCOPES.EVENT
      ? [id, actorId, String(reason).trim(), scope, eventId]
      : [id, actorId, String(reason).trim()];
  const result = await client.query(
    `UPDATE emergency_controls SET active = FALSE, deactivated_at = NOW(), deactivated_by = $2,
       deactivation_reason = $3 WHERE id = $1 AND active = TRUE${scopeClause} RETURNING *`,
    params
  );
  if (!result.rows[0]) throw new AppError('Control de emergencia activo no encontrado.', 404, 'NOT_FOUND');
  return result.rows[0];
};

module.exports = {
  SCOPES,
  loadActiveControls,
  buildEmergencyState,
  getEmergencyState,
  assertPublicRegistrationAllowed,
  assertManualOperationsAllowed,
  createControl,
  revokeControl,
};
