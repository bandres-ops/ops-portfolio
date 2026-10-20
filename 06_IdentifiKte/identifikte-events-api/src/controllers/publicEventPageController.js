const { tenantStore } = require('../middleware/tenantContext');
const { AppError } = require('../middleware/errorHandler');
const service = require('../services/publicEventPageService');

const context = (req) => ({ organizationId: tenantStore.getStore()?.organizationId || req.eventAccess?.organizationId || req.user?.organizationId,
  eventId: req.params.eventId, actorId: req.user?.id });

const uploadCover = async (req, res, next) => {
  try {
    if (!req.file) throw new AppError('No se proporcionó una imagen.', 400, 'BAD_REQUEST');
    const { createStoredFile, CLASSIFICATIONS } = require('../services/storedFileService');
    const organizationId = context(req).organizationId;
    const db = require('../config/database');
    await db.withTenantTransaction(organizationId, (client) => createStoredFile({
      organizationId,
      eventId: req.params.eventId,
      storageProvider: req.file.storageProvider || (process.env.STORAGE_PROVIDER || 'local').toLowerCase(),
      objectKey: req.file.storageKey,
      classification: CLASSIFICATIONS.PUBLIC_ASSET,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      createdBy: req.user.id,
      client,
    }));
    req.file.storagePersisted = true;
    res.json({ success: true, data: { url: req.file.publicUrl || `/uploads/${req.file.filename}` } });
  } catch (error) { next(error); }
};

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

module.exports = { getAdminPage, saveDraft, calculateRoute, publish, unpublish, getPublicPage, uploadCover };
