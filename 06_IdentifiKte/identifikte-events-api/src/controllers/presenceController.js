const { AppError } = require('../middleware/errorHandler');
const { recordPresenceSignal } = require('../services/staffPresenceService');

const postPresenceHeartbeat = async (req, res, next) => {
  try {
    if (Object.keys(req.body || {}).length) throw new AppError('El heartbeat de presencia no acepta datos adicionales', 400, 'INVALID_PRESENCE_PAYLOAD');
    const { eventId } = req.params;
    const { staffId, scope } = req.eventAccess || {};
    if (scope !== 'staff' || !staffId) throw new AppError('Solo el staff asignado puede enviar presencia', 403, 'FORBIDDEN');
    const result = await recordPresenceSignal({ organizationId: req.user.organizationId, eventId, staffId, source: 'heartbeat' });
    if (!result.accepted) throw new AppError('El evento no está operativo o el staff no está asignado', 403, result.reason);
    if (result.changed) {
      const io = req.app.get('io');
      io?.to(`event:${eventId}`).emit('staff:presence-update', { eventId, staffId, state: 'ONLINE', operationalEventId: result.operationalEventId });
      if (result.operationalEventId) io?.to(`event:${eventId}`).emit('operational.event', { id: result.operationalEventId, eventId, type: 'STAFF_ONLINE' });
    }
    res.status(200).json({ success: true, data: { state: 'ONLINE', changed: result.changed } });
  } catch (error) { next(error); }
};

module.exports = { postPresenceHeartbeat };
