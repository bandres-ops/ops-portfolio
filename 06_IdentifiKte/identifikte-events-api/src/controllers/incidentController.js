const { tenantStore } = require('../middleware/tenantContext');
const { AppError } = require('../middleware/errorHandler');
const { createIncident, listIncidents, getIncident, updateIncident } = require('../services/incidentService');

const organizationIdFor = (req) => tenantStore.getStore()?.organizationId || req.user?.organizationId;

const emitIncidentUpdate = (req, eventId, incident, type) => {
  req.app.get('io')?.to(`event:${eventId}`).emit('incident.updated', {
    eventId,
    incidentId: incident.id,
    type,
    status: incident.status,
  });
};

const emitAssignmentNotification = (req, incident) => {
  const assignment = incident.assignmentNotification;
  if (assignment) req.app.get('io')?.to(`staff:${assignment.staffId}`).emit('notification.created', assignment.notification);
};

const publicIncident = ({ assignmentNotification, ...incident }) => incident;

const getIncidents = async (req, res, next) => {
  try {
    const data = await listIncidents({ organizationId: organizationIdFor(req), eventId: req.params.eventId, actorScope: req.eventAccess?.scope, actorId: req.user.id, actorStaffId: req.eventAccess?.staffId, permissions: req.eventAccess?.permissions, filters: req.query });
    res.json({ success: true, data });
  } catch (error) { next(error); }
};

const getIncidentById = async (req, res, next) => {
  try {
    const data = await getIncident({ organizationId: organizationIdFor(req), eventId: req.params.eventId, incidentId: req.params.incidentId, actorScope: req.eventAccess?.scope, actorId: req.user.id, actorStaffId: req.eventAccess?.staffId, permissions: req.eventAccess?.permissions });
    res.json({ success: true, data });
  } catch (error) { next(error); }
};

const postIncident = async (req, res, next) => {
  try {
    const incident = await createIncident({ organizationId: organizationIdFor(req), eventId: req.params.eventId, actorId: req.user.id, actorScope: req.eventAccess?.scope, actorStaffId: req.eventAccess?.staffId, permissions: req.eventAccess?.permissions, idempotencyKey: req.get('Idempotency-Key'), input: req.body || {} });
    emitIncidentUpdate(req, req.params.eventId, incident, 'created');
    emitAssignmentNotification(req, incident);
    res.status(201).json({ success: true, data: { incident: publicIncident(incident) } });
  } catch (error) { next(error); }
};

const patchIncident = async (req, res, next) => {
  try {
    const allowed = ['assignedStaffId', 'status', 'severity', 'resolutionNotes', 'cancelReason'];
    const input = req.body || {};
    const unknown = Object.keys(input).filter((key) => !allowed.includes(key));
    if (unknown.length) throw new AppError('La actualización del incidente contiene campos no permitidos.', 400, 'INVALID_INCIDENT_UPDATE');
    if (!Object.keys(input).length) throw new AppError('No hay cambios para aplicar.', 400, 'INVALID_INCIDENT_UPDATE');
    const incident = await updateIncident({ organizationId: organizationIdFor(req), eventId: req.params.eventId, incidentId: req.params.incidentId, actorId: req.user.id, actorScope: req.eventAccess?.scope, actorStaffId: req.eventAccess?.staffId, permissions: req.eventAccess?.permissions, input });
    emitIncidentUpdate(req, req.params.eventId, incident, input.status ? 'status_changed' : 'updated');
    emitAssignmentNotification(req, incident);
    res.json({ success: true, data: { incident: publicIncident(incident) } });
  } catch (error) { next(error); }
};

module.exports = { getIncidents, getIncidentById, postIncident, patchIncident };
