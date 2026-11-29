const { z } = require('zod');
const { AppError } = require('../middleware/errorHandler');
const { getEventReadiness } = require('../services/readiness/eventReadinessService');
const params = z.object({ eventId: z.string().uuid() });
const get = async (req, res, next) => {
  try {
    const organizationId = req.eventAccess?.organizationId;
    if (!organizationId) throw new AppError('Contexto de evento requerido.', 403, 'EVENT_ACCESS_REQUIRED');
    res.set('Cache-Control', 'private, no-store'); res.vary('Authorization');
    res.json({ success: true, data: await getEventReadiness(organizationId, req.params.eventId) });
  } catch (error) { next(error); }
};
module.exports = { get, params };
