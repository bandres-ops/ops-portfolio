const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const {
  SCOPES,
  getEmergencyState,
  createControl,
  revokeControl,
} = require('../services/emergencyControlService');

const assertConfirmedScope = (req, scope) => {
  if (req.body.confirm !== true) throw new AppError('Debe confirmar explícitamente la operación.', 400, 'EMERGENCY_CONFIRMATION_REQUIRED');
  if (scope === SCOPES.GLOBAL && !['superadmin', 'saas_owner'].includes(req.user.role)) {
    throw new AppError('Solo superadmin puede pausar globalmente.', 403, 'FORBIDDEN');
  }
  if (!['superadmin', 'saas_owner', 'admin', 'owner'].includes(req.user.role)) {
    throw new AppError('No tenés permisos para controlar emergencias.', 403, 'FORBIDDEN');
  }
};

const createEmergencyControl = async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const scope = req.body.scope || SCOPES.GLOBAL;
    assertConfirmedScope(req, scope);
    const organizationId = scope === SCOPES.ORGANIZATION ? (req.body.organizationId || req.user.organizationId) : null;
    const eventId = scope === SCOPES.EVENT ? (req.body.eventId || req.params.eventId) : null;
    if (scope === SCOPES.ORGANIZATION && organizationId !== req.user.organizationId && !['superadmin', 'saas_owner'].includes(req.user.role)) {
      throw new AppError('No tenés acceso a esa organización.', 403, 'FORBIDDEN');
    }
    const control = await createControl(client, {
      scope, organizationId, eventId,
      flags: req.body,
      reason: req.body.reason,
      actorId: req.user.id,
    });
    req.auditEntityId = control.id;
    req.auditEventId = eventId;
    req.auditOrganizationId = organizationId;
    req.auditDetails = { scope, reason: control.reason, activated_at: control.activated_at };
    return res.status(201).json({ success: true, data: control });
  } catch (error) { return next(error); } finally { client.release(); }
};

const getEmergencyControlState = async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId || req.query.organizationId || null;
    const eventId = req.params.eventId || req.query.eventId || null;
    const state = await getEmergencyState(db, { organizationId, eventId });
    return res.json({ success: true, data: state });
  } catch (error) { return next(error); }
};

const revokeEmergencyControl = async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    if (req.body.confirm !== true) throw new AppError('Debe confirmar explícitamente la operación.', 400, 'EMERGENCY_CONFIRMATION_REQUIRED');
    if (!['superadmin', 'saas_owner', 'admin', 'owner'].includes(req.user.role)) throw new AppError('No tenés permisos.', 403, 'FORBIDDEN');
    const scope = req.emergencyScope || null;
    const control = await revokeControl(client, {
      id: req.params.controlId,
      reason: req.body.reason,
      actorId: req.user.id,
      scope,
      organizationId: scope === SCOPES.ORGANIZATION ? req.user.organizationId : null,
      eventId: scope === SCOPES.EVENT ? req.params.eventId : null,
    });
    req.auditEntityId = control.id;
    req.auditEventId = control.event_id || req.params.eventId || null;
    req.auditOrganizationId = control.organization_id || null;
    req.auditDetails = { scope: control.scope, deactivation_reason: control.deactivation_reason };
    return res.json({ success: true, data: control });
  } catch (error) { return next(error); } finally { client.release(); }
};

module.exports = { createEmergencyControl, getEmergencyControlState, revokeEmergencyControl };
