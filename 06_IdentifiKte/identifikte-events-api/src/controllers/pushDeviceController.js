const db = require('../config/database');
const { tenantStore } = require('../middleware/tenantContext');
const service = require('../services/pushDeviceService');

const organizationIdFor = (req) => tenantStore.getStore()?.organizationId || req.user?.organizationId;

const registerDevice = async (req, res, next) => {
  try {
    const organizationId = organizationIdFor(req);
    const device = await db.withTenantTransaction(organizationId, (client) => service.register({ client, organizationId, userId: req.user.id, ...req.body }));
    res.status(201).json({ success: true, data: { device } });
  } catch (error) { next(error); }
};

const revokeDevice = async (req, res, next) => {
  try {
    const organizationId = organizationIdFor(req);
    const result = await db.withTenantTransaction(organizationId, (client) => service.revoke({ client, organizationId, userId: req.user.id, token: req.body?.token }));
    res.json({ success: true, data: result });
  } catch (error) { next(error); }
};

module.exports = { registerDevice, revokeDevice };

