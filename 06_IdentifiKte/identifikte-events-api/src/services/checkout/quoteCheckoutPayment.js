const { assertCheckoutPaymentAllowed } = require('./assertCheckoutPaymentAllowed');
const { buildTicketPricingSnapshot } = require('./buildTicketPricingSnapshot');
const { resolveEventBillingContext } = require('../billing/planResolutionService');
const { hasFeature } = require('../billing/featureEntitlementService');
const { createFeatureUnavailableError } = require('../billing/featureEntitlementService');
const { decryptIfEncrypted } = require('../cryptoService');
const { normalizePriceMode } = require('../ticketPricing');
const { calculateTicketPrice } = require('../ticketPricing');

const { AppError } = require('../../middleware/errorHandler');
const { resolveCheckoutCollection, resolveCheckoutFeePercent } = require('./checkoutCollectionPolicy');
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
  const feePercent = resolveCheckoutFeePercent(billingContext, baseAmount);
  const { manualPaymentsEnabled, manualCollection } = resolveCheckoutCollection(event, tenantToken);

  const pricingMode = normalizePriceMode(
    selectedTicket?.pricing_mode || event.settings?.ticket_pricing_mode,
    { legacyDefault: true }
  );
  // Offline sales accrue the plan commission against the organization; no
  // marketplace split or extra participant charge is implied by this snapshot.
  const appliedFeePercent = feePercent;
  const priceBreakdown = calculateTicketPrice({
    baseAmount,
    feePercent: appliedFeePercent,
    pricingMode: manualCollection ? 'final_price' : pricingMode,
    currency: orgCurrency,
  });
  const platformFeeAmount = priceBreakdown.identifikteFeeAmount;
  const buyerTotal = priceBreakdown.buyerTotal;
  additionalData.ticket_pricing_snapshot = buildTicketPricingSnapshot({
    pricingMode: priceBreakdown.pricingMode,
    selectedTicket,
    coreValues,
    priceBreakdown,
    feePercent,
    appliedFeePercent,
    platformFeeAmount,
    buyerTotal,
    orgCurrency,
  });
  additionalData.organization_commission_snapshot = {
    version: 1, fee_percent: feePercent, amount: platformFeeAmount, currency: orgCurrency,
    collection: manualCollection ? 'organization_receivable' : 'marketplace_requested', captured_at: new Date().toISOString(),
  };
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
