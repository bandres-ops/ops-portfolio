const { resolveEventBillingContext } = require('../../billing/planResolutionService');
const { createFeatureUnavailableError } = require('../../billing/featureEntitlementService');
const validateUpdatedEventFreeAccess = async ({ existingEvent, status, settings }) => {
  const billingContext = await resolveEventBillingContext(existingEvent.id);
  const allowsFreeEvents = billingContext.allowsFreeEvents;

  const newStatus = status !== undefined ? status : existingEvent.status;
  const newSettings = settings !== undefined ? settings : existingEvent.settings;
  const activeTicketPrices = (newSettings.ticket_types || [])
    .filter((ticket) => ticket.active !== false)
    .map((ticket) => Number(ticket.price));
  const price = activeTicketPrices.length
    ? activeTicketPrices.some((value) => value > 0)
      ? 1
      : 0
    : Number(newSettings?.price || 0);

  if (!allowsFreeEvents && newStatus === 'active' && price === 0) {
    throw createFeatureUnavailableError('FREE_EVENTS');
  }
};
module.exports = { validateUpdatedEventFreeAccess };
