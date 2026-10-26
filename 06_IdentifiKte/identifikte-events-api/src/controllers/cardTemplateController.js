const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const service = require('../services/cardTemplateService');

const context = (req) => {
  const organizationId = req.user?.organizationId;
  if (!organizationId) throw new AppError('Contexto de organización requerido.', 403, 'ORGANIZATION_CONTEXT_REQUIRED');
  return { organizationId, actor: { id: req.user.id, role: req.user.role } };
};
const run = (method, status = 200, useParams = true) => async (req, res, next) => {
  try {
    const { organizationId, actor } = context(req);
    const data = await db.withTenantTransaction(organizationId, (client) => method({
      client, organizationId, actor, ...(useParams ? req.params : {}), ...(req.body || {}),
    }));
    res.status(status).json({ success: true, data });
  } catch (error) { next(error); }
};

module.exports = {
  list: run(service.list),
  getActive: run(service.getActive, 200, false),
  get: run(service.get),
  create: run(service.create, 201, false),
  update: run(service.update),
  publish: run(service.publish),
  archive: run(service.archive),
  remove: run(service.remove),
  listVersions: async (req, res, next) => {
    try {
      const { organizationId } = context(req);
      const data = await db.withTenantTransaction(organizationId, async (client) => (await service.get({ client, organizationId, templateId: req.params.templateId })).versions);
      res.json({ success: true, data: { versions: data } });
    } catch (error) { next(error); }
  },
  getVersion: run(service.getVersion),
};
