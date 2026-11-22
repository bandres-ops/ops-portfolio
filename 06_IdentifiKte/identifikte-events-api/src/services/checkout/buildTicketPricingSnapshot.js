const buildTicketPricingSnapshot = ({
  pricingMode,
  selectedTicket,
  coreValues,
  priceBreakdown,
  feePercent,
  appliedFeePercent,
  platformFeeAmount,
  buyerTotal,
  orgCurrency,
}) => {
  return {
    version: 1,
    pricing_mode: pricingMode,
    ticket_type: selectedTicket?.name || String(coreValues.ticket_type || ''),
    ticket_type_id: selectedTicket?.id || null,
    base_amount: priceBreakdown.baseAmount,
    identifikte_fee_percent: feePercent,
    applied_fee_percent: appliedFeePercent,
    identifikte_fee_amount: platformFeeAmount,
    buyer_total: buyerTotal,
    currency: orgCurrency,
    captured_at: new Date().toISOString(),
  };
};
module.exports = { buildTicketPricingSnapshot };
