const { resolveEventBillingContext } = require('./planResolutionService');
const { calculateTicketPrice, PRICE_MODES } = require('../ticketPricing');
const { AppError } = require('../../middleware/errorHandler');

const quoteOrganizationCommission = async ({ eventId, amount, currency = 'ARS', client, additionalData = {}, capturedFeePercent, capturedCommissionAmount }) => {
  const captured = capturedFeePercent ?? additionalData.ticket_pricing_snapshot?.identifikte_fee_percent;
  const feePercent = captured ?? (await resolveEventBillingContext(eventId, client)).feePercent;
  if (amount > 0 && feePercent == null) {
    throw new AppError('Configurá la comisión del plan antes de registrar una venta pagada.', 409, 'PLATFORM_FEE_NOT_CONFIGURED');
  }
  const quote = calculateTicketPrice({ baseAmount: amount, feePercent: feePercent ?? 0, pricingMode: PRICE_MODES.FINAL, currency });
  const commissionAmount = capturedCommissionAmount == null ? quote.identifikteFeeAmount
    : calculateTicketPrice({ baseAmount: capturedCommissionAmount, feePercent: 0, pricingMode: PRICE_MODES.FINAL, currency }).baseAmount;
  if (commissionAmount > amount) throw new AppError('La comisión registrada supera el importe de la venta.', 409, 'INVALID_PLATFORM_FEE');
  return { feePercent: quote.feePercent, amount: commissionAmount,
    snapshot: { version: 1, fee_percent: quote.feePercent, amount: commissionAmount,
      currency, collection: 'organization_receivable', captured_at: new Date().toISOString() } };
};

const quoteRegistrationCommission = (registration, eventId, client) => quoteOrganizationCommission({
  eventId, client, amount: Number(registration.buyer_total ?? registration.ticket_price ?? 0),
  currency: registration.currency || 'ARS', additionalData: registration.additional_data || {},
  capturedFeePercent: Number(registration.identifikte_fee_percent) > 0 ? Number(registration.identifikte_fee_percent) : undefined,
  capturedCommissionAmount: Number(registration.identifikte_fee_amount) > 0 ? Number(registration.identifikte_fee_amount) : undefined,
});

module.exports = { quoteOrganizationCommission, quoteRegistrationCommission };
