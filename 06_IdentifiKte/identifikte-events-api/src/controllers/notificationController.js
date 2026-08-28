const db = require('../config/database');
const { tenantStore } = require('../middleware/tenantContext');
const { listForUser, markReadForUser } = require('../services/internalNotificationService');

const organizationIdFor = (req) => tenantStore.getStore()?.organizationId || req.user?.organizationId;

const listNotifications = async (req, res, next) => {
  try {
    const organizationId = organizationIdFor(req);
    const data = await db.withTenantTransaction(organizationId, (client) => listForUser({ client, organizationId, userId: req.user.id, unreadOnly: String(req.query.unread || '') === 'true', limit: req.query.limit, cursor: req.query.cursor }));
    res.json({ success: true, data });
  } catch (error) { next(error); }
};

const markNotificationRead = async (req, res, next) => {
  try {
    const organizationId = organizationIdFor(req);
    const notification = await db.withTenantTransaction(organizationId, (client) => markReadForUser({ client, organizationId, userId: req.user.id, notificationId: req.params.notificationId }));
    res.json({ success: true, data: { notification } });
  } catch (error) { next(error); }
};

module.exports = { listNotifications, markNotificationRead };
