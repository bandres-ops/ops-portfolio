const { createOrRecoverPreference } = require('../ticketCheckoutPreferenceService');
const mercadoPagoService = require('../mercadoPagoService');
const createCheckoutPreference = async ({
  event,
  registration,
  buyerTotal,
  orgCurrency,
  platformFeeAmount,
  accessToken,
}) =>
  createOrRecoverPreference({
    organizationId: event.organization_id,
    event,
    registration,
    amount: buyerTotal,
    currencyId: orgCurrency,
    marketplaceFeeAmount: platformFeeAmount,
    createPreference: () =>
      mercadoPagoService.createCheckoutPreference({
        event,
        registration,
        amount: buyerTotal,
        currencyId: orgCurrency,
        tenantToken: accessToken,
        marketplaceFeeAmount: platformFeeAmount,
      }),
  });
module.exports = { createCheckoutPreference };
