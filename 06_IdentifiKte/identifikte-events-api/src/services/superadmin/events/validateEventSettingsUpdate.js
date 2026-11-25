const { validateTicketSettingsHistory } = require('./validateTicketSettingsHistory.js');
const { sanitizeIntegrationSettings } = require('../../eventSettingsService');
const { isDeepStrictEqual } = require('node:util');
const { AppError } = require('../../../middleware/errorHandler');

const validateEventSettingsUpdate = async ({ settings, existingEvent, canManagePayments }) => {
  const submittedSettings = settings;
  const submittedPaymentMethods = Object.prototype.hasOwnProperty.call(submittedSettings, 'payment_methods');
  const sanitizedSettings = sanitizeIntegrationSettings(
    { ...(existingEvent.settings || {}), ...submittedSettings },
    existingEvent.settings || {}
  );
  if (submittedPaymentMethods) {
    const currentPaymentMethods =
      sanitizeIntegrationSettings(
        { payment_methods: existingEvent.settings?.payment_methods || {} },
        existingEvent.settings || {}
      ).payment_methods || {};
    if (!canManagePayments && !isDeepStrictEqual(sanitizedSettings.payment_methods, currentPaymentMethods)) {
      throw new AppError('No tenes permisos para modificar la configuración de cobros', 403, 'FORBIDDEN');
    }
  }
  settings = sanitizedSettings;
  if (Array.isArray(settings.ticket_types)) {
    await validateTicketSettingsHistory({ settings, existingEvent });
  }
  return { settings };
};
module.exports = { validateEventSettingsUpdate };
