const db = require('../../../config/database');
const { createManualRegistration } = require('../../../services/manualRegistrationService');
const { observeCapacityThresholds } = require('../../../services/automationTriggerService');
const { logger } = require('../../../config/logger');
const { AppError } = require('../../../middleware/errorHandler');
const createManualRegistrationController = async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const organizationId = req.user?.organizationId || req.eventAccess?.organizationId;
    const result = await createManualRegistration({
      client,
      eventId: req.params.eventId,
      organizationId,
      actorId: req.user.id,
      input: req.body,
      event: req.event,
    });
    req.auditEntityId = result.registration.id;
    req.auditDetails = {
      source: result.registration.registration_source,
      payment_method: result.registration.payment_method,
      reason: result.registration.manual_reason,
      amount: result.registration.buyer_total,
      classification: req.body.classification,
      participant_profile_id: result.participantProfile.id,
    };
    void observeCapacityThresholds({ organizationId, eventId: req.params.eventId }).catch((error) =>
      logger.warn({
        event: 'capacity_automation_observation_failed',
        eventId: req.params.eventId,
        organizationId,
        errorCode: error.code,
      })
    );
    const responseResult = Object.fromEntries(
      Object.entries(result).filter(([key]) => key !== 'participantProfile')
    );
    responseResult.registration = Object.fromEntries(
      Object.entries(result.registration).filter(([key]) => key !== 'participant_profile_id')
    );
    return res
      .status(201)
      .json({ success: true, data: { ...responseResult, source: result.registration.registration_source } });
  } catch (error) {
    if (error?.message?.includes('SOLD_OUT_TRIGGER')) {
      return next(new AppError('No hay cupos disponibles. El evento está lleno.', 409, 'SOLD_OUT'));
    }
    return next(error);
  } finally {
    client.release();
  }
};
module.exports = { createManualRegistrationController };
