const { tenantStore } = require('../middleware/tenantContext');
const { AppError } = require('../middleware/errorHandler');
const { listAlerts, getAlert, updateAlert } = require('../services/alertCenterService');

const organizationIdFor = (req) => tenantStore.getStore()?.organizationId || req.user?.organizationId;

const emitAlertUpdate = (req, eventId, alert, type) => {
  req.app.get('io')?.to(`event:${eventId}`).emit('alert.updated', { eventId, alertId: alert.id, type, status: alert.status });
};

const getAlerts = async (req, res, next) => {
  try { res.json({ success: true, data: await listAlerts({ organizationId: organizationIdFor(req), eventId: req.params.eventId, filters: req.query }) }); } catch (error) { next(error); }
};
const getAlertById = async (req, res, next) => {
  try { res.json({ success: true, data: await getAlert({ organizationId: organizationIdFor(req), eventId: req.params.eventId, alertId: req.params.alertId }) }); } catch (error) { next(error); }
};
const commandAlert = (command) => async (req, res, next) => {
  try {
    const allowed = command === 'ASSIGN' ? ['assignedStaffId'] : command === 'RESOLVE' ? ['resolutionNote'] : [];
    const input = req.body || {};
    const unknown = Object.keys(input).filter((key) => !allowed.includes(key));
    if (unknown.length) throw new AppError('La operación contiene campos no permitidos.', 400, 'INVALID_ALERT_COMMAND');
    const alert = await updateAlert({ organizationId: organizationIdFor(req), eventId: req.params.eventId, alertId: req.params.alertId, actorId: req.user.id, input: { ...input, command } });
    emitAlertUpdate(req, req.params.eventId, alert, command.toLowerCase());
    res.json({ success: true, data: { alert } });
  } catch (error) { next(error); }
};

module.exports = { getAlerts, getAlertById, acknowledgeAlert: commandAlert('ACKNOWLEDGE'), resolveAlert: commandAlert('RESOLVE'), assignAlert: commandAlert('ASSIGN') };
