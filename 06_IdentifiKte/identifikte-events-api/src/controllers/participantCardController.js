const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const service = require('../services/participantCardService');

const context = (req) => {
  const organizationId = req.user?.organizationId;
  if (!organizationId) throw new AppError('Contexto de organización requerido.', 403, 'ORGANIZATION_CONTEXT_REQUIRED');
  if (!req.user?.id || !req.user?.role) throw new AppError('Autenticación requerida.', 401, 'UNAUTHORIZED');
  return { organizationId, actor: { id: req.user.id, role: req.user.role } };
};
const run = (method, status = 200) => async (req, res, next) => {
  try {
    const { organizationId, actor } = context(req);
    const data = await db.withTenantTransaction(organizationId, (client) => method({
      client, organizationId, profileId: req.params.profileId, actor, req,
      eventId: req.query.eventId || null, search: req.query.search || '', page: Number(req.query.page || 1), limit: Number(req.query.limit || 25),
      reason: req.body?.reason || null,
    }));
    res.status(status).json({ success: true, data });
  } catch (error) { next(error); }
};

module.exports = {
  listEvents: run(service.getParticipantEvents),
  listParticipants: run(service.getParticipants),
  getParticipant: run(service.getParticipant),
  checkPrint: run(service.checkPrint),
  issueCard: run(service.issueCard, 201),
  replaceCard: run(service.replaceCard, 201),
  printCard: run(service.recordPrinted),
  deliverCard: run(service.deliverCard),
  cancelCard: run(service.cancelCard),
  revokeCredential: run(service.revokeProfilePhysicalCredential),
};
