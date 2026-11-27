const paymentWebhookRepository = require('../../repositories/paymentWebhookRepository');
const { AppError } = require('../../middleware/errorHandler');
const db = require('../../config/database');
const loadWebhookRegistration = async ({ referenceId, client, tokenOrganizationId, payment }) => {
  const registrationId = referenceId;
  const registrationResult = await paymentWebhookRepository.lockRegistrationWithEvent(client, [
    registrationId,
  ]);
  if (registrationResult.rows.length === 0) {
    throw new AppError('Inscripcion no encontrada', 404, 'NOT_FOUND');
  }
  const registration = registrationResult.rows[0];
  if (String(tokenOrganizationId) !== String(registration.organization_id)) {
    throw new AppError('El pago no pertenece a la organizaciÃ³n esperada', 409, 'ORGANIZATION_MISMATCH');
  }
  await db.applyContext(client, { organizationId: registration.organization_id, scope: 'tenant' });
  if (payment.metadata?.event_id && payment.metadata.event_id !== registration.event_id) {
    throw new AppError('El pago pertenece a otro evento', 409, 'EVENT_MISMATCH');
  }
  return registration;
};
module.exports = { loadWebhookRegistration };
