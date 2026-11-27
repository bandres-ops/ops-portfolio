const { assertCheckoutPaymentAllowed } = require('./assertCheckoutPaymentAllowed');
const { buildTicketPricingSnapshot } = require('./buildTicketPricingSnapshot');
const { resolveEventBillingContext } = require('../billing/planResolutionService');
const { hasFeature } = require('../billing/featureEntitlementService');
const { createFeatureUnavailableError } = require('../billing/featureEntitlementService');
const { decryptIfEncrypted } = require('../cryptoService');
const { normalizePriceMode } = require('../ticketPricing');
const { calculateTicketPrice } = require('../ticketPricing');

const { AppError } = require('../../middleware/errorHandler');
const quoteCheckoutPayment = async ({
  event,
  client,
  baseAmount,
  orgQuery,
  selectedTicket,
  orgCurrency,
  additionalData,
  coreValues,
}) => {
  const billingContext = await resolveEventBillingContext(event.id, client);
  const allowsFreeEvents = await hasFeature(event.organization_id, event.id, 'FREE_EVENTS', client);
  if (baseAmount === 0 && !allowsFreeEvents) {
    throw createFeatureUnavailableError('FREE_EVENTS');
  }

  // Ticket sales always use the seller OAuth account, never the platform
  // credential or an event-level legacy override.
  const tenantToken = decryptIfEncrypted(orgQuery.rows[0]?.mp_access_token);
  const feePercent = Number(billingContext.feePercent ?? 0);
  const manualPaymentsEnabled =
    event.settings?.payment_methods?.manual?.enabled === true ||
    event.settings?.allow_offline_payments === true;
  const manualCollection = !tenantToken && manualPaymentsEnabled;

  const pricingMode = normalizePriceMode(
    selectedTicket?.pricing_mode || event.settings?.ticket_pricing_mode,
    { legacyDefault: true }
  );
  // Offline payments have no Marketplace split. Never describe or store a
  // manual transfer as if IdentifiKte had collected the platform commission.
  const appliedFeePercent = manualCollection ? 0 : feePercent;
  const priceBreakdown = calculateTicketPrice({
    baseAmount,
    feePercent: appliedFeePercent,
    pricingMode,
    currency: orgCurrency,
  });
  const platformFeeAmount = priceBreakdown.identifikteFeeAmount;
  const buyerTotal = priceBreakdown.buyerTotal;
  additionalData.ticket_pricing_snapshot = buildTicketPricingSnapshot({
    pricingMode,
    selectedTicket,
    coreValues,
    priceBreakdown,
    feePercent,
    appliedFeePercent,
    platformFeeAmount,
    buyerTotal,
    orgCurrency,
  });
  assertCheckoutPaymentAllowed({ buyerTotal });

  if (buyerTotal > 0 && !tenantToken && !manualPaymentsEnabled) {
    throw new AppError(
      'El organizador de este evento aun no configuro los metodos de pago',
      400,
      'MP_NOT_CONFIGURED'
    );
  }

  // Determine Provider
  const paymentProvider = buyerTotal > 0 && manualCollection ? 'manual' : 'mercadopago';
  return { buyerTotal, platformFeeAmount, paymentProvider, feePercent };
};
module.exports = { quoteCheckoutPayment };
