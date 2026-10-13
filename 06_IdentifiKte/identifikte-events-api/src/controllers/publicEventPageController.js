const { tenantStore } = require('../middleware/tenantContext');
const { AppError } = require('../middleware/errorHandler');
const service = require('../services/publicEventPageService');

const context = (req) => ({ organizationId: tenantStore.getStore()?.organizationId || req.eventAccess?.organizationId || req.user?.organizationId,
  eventId: req.params.eventId, actorId: req.user?.id });

const getAdminPage = async (req, res, next) => {
  try { res.json({ success: true, data: await service.getAdminPage(context(req)) }); } catch (error) { next(error); }
};
const saveDraft = async (req, res, next) => {
  try {
    if (!req.body || !req.body.content) throw new AppError('Contenido requerido.', 400, 'VALIDATION_ERROR');
    res.json({ success: true, data: await service.saveDraft({ ...context(req), content: req.body.content }) });
  } catch (error) { next(error); }
};
const calculateRoute = async (req, res, next) => {
  try {
    const { route } = req.body || {};
    if (!route || !route.originPoint || !route.destinationPoint) throw new AppError('Origen y destino con coordenadas son obligatorios.', 400, 'VALIDATION_ERROR');
    res.json({ success: true, data: await service.calculateDraftRoute({ ...context(req), route }) });
  } catch (error) { next(error); }
};
const publish = async (req, res, next) => {
  try { res.json({ success: true, data: await service.publish(context(req)) }); } catch (error) { next(error); }
};
const unpublish = async (req, res, next) => {
  try { res.json({ success: true, data: await service.unpublish(context(req)) }); } catch (error) { next(error); }
};
const getPublicPage = async (req, res, next) => {
  try {
    const data = await service.getPublicPage(req.params.slug);
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, data });
  } catch (error) { next(error); }
};

module.exports = { getAdminPage, saveDraft, calculateRoute, publish, unpublish, getPublicPage };
