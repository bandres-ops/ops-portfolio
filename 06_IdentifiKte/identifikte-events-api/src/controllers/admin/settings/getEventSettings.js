const { getSettings: getEventSettingsData } = require('../../../services/eventSettingsService');
const db = require('../../../config/database');
const { toAdminEventDto } = require('../../../dtos/eventSettingsDto');
const getEventSettings = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const event = await getEventSettingsData(db, eventId);
    const canManagePayments = ['owner', 'superadmin', 'saas_owner'].includes(req.user?.role);
    res.json({
      success: true,
      data: {
        event: toAdminEventDto(event, { canManagePayments }),
      },
    });
  } catch (err) {
    next(err);
  }
};
module.exports = { getEventSettings };
