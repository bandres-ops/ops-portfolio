const db = require('../config/database');
const service = require('../services/cardDataService');
const handler = (method) => async (req, res, next) => {
  try {
    const organizationId = req.user.organizationId;
    const data = await db.withTenantTransaction(organizationId, client => method({ client, organizationId, profileId: req.params.profileId, actor: { id: req.user.id, role: req.user.role }, input: req.body }));
    res.json({ success: true, data });
  } catch (error) { next(error); }
};
module.exports = { getSettings: handler(service.getSettings), updateSettings: handler(service.updateSettings), updateParticipant: handler(service.updatePersonalData) };
