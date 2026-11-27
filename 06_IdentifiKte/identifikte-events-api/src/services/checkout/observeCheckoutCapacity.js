const { observeCapacityThresholds } = require('../automationTriggerService');
const { logger } = require('../../config/logger');
const observeCheckoutCapacity = ({ event }) =>
  void observeCapacityThresholds({ organizationId: event.organization_id, eventId: event.id }).catch(
    (error) =>
      logger.warn({
        event: 'capacity_automation_observation_failed',
        eventId: event.id,
        organizationId: event.organization_id,
        errorCode: error.code,
      })
  );
module.exports = { observeCheckoutCapacity };
