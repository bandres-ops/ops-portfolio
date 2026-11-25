const { updateSettings: updateEventSettingsData } = require('../../../services/eventSettingsService');
const db = require('../../../config/database');
const { toAdminEventDto } = require('../../../dtos/eventSettingsDto');
const { observeCapacityThresholds } = require('../../../services/automationTriggerService');
const { logger } = require('../../../config/logger');
const updateEventSettings = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const canManagePayments = ['owner', 'superadmin', 'saas_owner'].includes(req.user?.role);
    const { existingEvent, event } = await updateEventSettingsData(db, eventId, req.body.settings || {}, {
      canManagePayments,
    });

    const { calculateDiff } = require('../../../utils/auditUtils');
    const diffConfig = [{ field: 'settings', label: 'Configuración', ignoreIfEmpty: true }];

    req.auditDetails = {
      changed_fields: calculateDiff(
        toAdminEventDto(existingEvent, { canManagePayments }),
        toAdminEventDto(event, { canManagePayments }),
        diffConfig
      ),
    };
    if (Object.prototype.hasOwnProperty.call(req.body.settings || {}, 'capacity')) {
      void observeCapacityThresholds({ organizationId: event.organization_id, eventId }).catch((error) =>
        logger.warn({
          event: 'capacity_automation_observation_failed',
          eventId,
          organizationId: event.organization_id,
          errorCode: error.code,
        })
      );
    }

    res.json({
      success: true,
      data: toAdminEventDto(event, { canManagePayments }),
    });
  } catch (err) {
    next(err);
  }
};
module.exports = { updateEventSettings };
