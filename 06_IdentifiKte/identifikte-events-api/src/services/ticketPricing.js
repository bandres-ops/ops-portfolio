const { AppError } = require('../middleware/errorHandler');

const PRICE_MODES = Object.freeze({
  FINAL: 'final_price',
  BASE_PLUS_PLATFORM_FEE: 'base_plus_platform_fee',
});

const roundCents = (value) => Math.round((Number(value) || 0) * 100);
const centsToAmount = (value) => Number((value / 100).toFixed(2));
const percentageOfCents = (amountCents, percent) => Math.round((amountCents * Number(percent || 0)) / 100);

function normalizePriceMode(value, { legacyDefault = false } = {}) {
  if (value === PRICE_MODES.FINAL || value === PRICE_MODES.BASE_PLUS_PLATFORM_FEE) return value;
  return legacyDefault ? PRICE_MODES.BASE_PLUS_PLATFORM_FEE : PRICE_MODES.FINAL;
}

function calculateTicketPrice({ baseAmount, feePercent, pricingMode }) {
  const baseCents = Math.max(0, roundCents(baseAmount));
  const normalizedFeePercent = Number(feePercent ?? 0);
  if (!Number.isFinite(normalizedFeePercent) || normalizedFeePercent < 0 || normalizedFeePercent > 100) {
    throw new AppError('La comisión contractual de IdentifiKte no es válida', 500, 'INVALID_PLATFORM_FEE');
  }
  const feeCents = percentageOfCents(baseCents, normalizedFeePercent);
  const mode = normalizePriceMode(pricingMode, { legacyDefault: true });
  const buyerCents = baseCents + (mode === PRICE_MODES.BASE_PLUS_PLATFORM_FEE ? feeCents : 0);
  return {
    pricingMode: mode,
    baseAmount: centsToAmount(baseCents),
    feePercent: normalizedFeePercent,
    identifikteFeeAmount: centsToAmount(feeCents),
    buyerTotal: centsToAmount(buyerCents),
  };
}

function estimateOrganizerNet({ baseAmount, feePercent, pricingMode, mpRatePercent, vatPercent = 21 }) {
  const quote = calculateTicketPrice({ baseAmount, feePercent, pricingMode });
  const checkoutCents = roundCents(quote.buyerTotal);
  const processingCents = percentageOfCents(checkoutCents, mpRatePercent);
  const vatCents = percentageOfCents(processingCents, vatPercent);
  const marketplaceCents = roundCents(quote.identifikteFeeAmount);
  const netCents = checkoutCents - processingCents - vatCents - marketplaceCents;
  return {
    ...quote,
    mpProcessingEstimate: centsToAmount(processingCents),
    mpVatEstimate: centsToAmount(vatCents),
    organizerNetEstimate: centsToAmount(Math.max(0, netCents)),
    costsExceedBuyerTotal: netCents < 0,
    estimateOnly: true,
  };
}

function solveBasePriceForNet({ targetNet, feePercent, pricingMode, mpRatePercent, vatPercent = 21, maxAmount = 100000000 }) {
  const targetCents = roundCents(targetNet);
  if (targetCents <= 0) return 0;
  let low = 0;
  let high = roundCents(maxAmount);
  if (roundCents(estimateOrganizerNet({
    baseAmount: maxAmount, feePercent, pricingMode, mpRatePercent, vatPercent,
  }).organizerNetEstimate) < targetCents) return null;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const net = estimateOrganizerNet({
      baseAmount: centsToAmount(middle), feePercent, pricingMode, mpRatePercent, vatPercent,
    }).organizerNetEstimate;
    if (roundCents(net) >= targetCents) high = middle;
    else low = middle + 1;
  }
  return centsToAmount(low);
}

function resolveConfiguredTicket(tickets, selectedName) {
  if (!Array.isArray(tickets) || tickets.length === 0) return null;
  const activeTickets = Array.isArray(tickets) ? tickets.filter((ticket) => ticket?.active !== false) : [];
  if (!activeTickets.length) throw new AppError('No hay tipos de entrada disponibles.', 409, 'TICKET_TYPE_SOLD_OUT');
  const selected = activeTickets.find((ticket) => ticket.name === String(selectedName || '').trim());
  if (!selected) throw new AppError('Seleccioná un tipo de entrada disponible.', 400, 'INVALID_TICKET_TYPE');
  return selected;
}

module.exports = { PRICE_MODES, normalizePriceMode, calculateTicketPrice, estimateOrganizerNet, solveBasePriceForNet, resolveConfiguredTicket, roundCents, centsToAmount };
