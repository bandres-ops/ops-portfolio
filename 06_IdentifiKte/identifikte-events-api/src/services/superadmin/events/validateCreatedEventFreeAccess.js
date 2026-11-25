const { createFeatureUnavailableError } = require('../../billing/featureEntitlementService');
const validateCreatedEventFreeAccess = ({ settings, allowsFreeEvents, status }) => {
  const activeTicketPrices = (settings.ticket_types || [])
    .filter((ticket) => ticket.active !== false)
    .map((ticket) => Number(ticket.price));
  const price = activeTicketPrices.length
    ? activeTicketPrices.some((value) => value > 0)
      ? 1
      : 0
    : Number(settings?.price || 0);
  if (!allowsFreeEvents && status === 'active' && price === 0) {
    throw createFeatureUnavailableError('FREE_EVENTS');
  }
};
module.exports = { validateCreatedEventFreeAccess };
