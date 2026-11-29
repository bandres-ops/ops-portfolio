const { AppError } = require('../middleware/errorHandler');

const PRICE_MODES = Object.freeze({
  FINAL: 'final_price',
  BASE_PLUS_PLATFORM_FEE: 'base_plus_platform_fee',
});

const SUPPORTED_CURRENCIES = Object.freeze(['ARS', 'USD', 'EUR', 'MXN', 'CLP', 'COP']);
const currencyFractionDigits = (currency = 'ARS') => {
  const normalized = String(currency || 'ARS').toUpperCase();
  if (!SUPPORTED_CURRENCIES.includes(normalized)) {
    throw new AppError(`La moneda ${normalized} no está habilitada para checkout.`, 400, 'UNSUPPORTED_CHECKOUT_CURRENCY');
  }
  // Explicit checkout precision must not depend on runtime ICU metadata.
  return ['CLP', 'COP'].includes(normalized) ? 0 : 2;
};
const currencyScale = (currency) => 10 ** currencyFractionDigits(currency);
const roundCents = (value, currency = 'ARS') => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) throw new AppError('El importe debe ser un número positivo o cero.', 400, 'INVALID_PAYMENT_AMOUNT');
  const scale = currencyScale(currency);
  const minor = Math.round(amount * scale);
  if (!Number.isSafeInteger(minor) || Math.abs(amount - minor / scale) > 1e-9) {
    throw new AppError(`El importe tiene más decimales de los permitidos para ${String(currency).toUpperCase()}.`, 400, 'INVALID_CURRENCY_PRECISION');
  }
  return minor;
};
const centsToAmount = (value, currency = 'ARS') => Number((value / currencyScale(currency)).toFixed(currencyFractionDigits(currency)));
const percentageOfCents = (amountCents, percent) => Math.round((amountCents * Number(percent || 0)) / 100);

function normalizePriceMode(value, { legacyDefault = false } = {}) {
  if (value === PRICE_MODES.FINAL || value === PRICE_MODES.BASE_PLUS_PLATFORM_FEE) return value;
  return legacyDefault ? PRICE_MODES.BASE_PLUS_PLATFORM_FEE : PRICE_MODES.FINAL;
}

function calculateTicketPrice({ baseAmount, feePercent, pricingMode, currency = 'ARS' }) {
  const baseCents = roundCents(baseAmount, currency);
  const normalizedFeePercent = Number(feePercent ?? 0);
  if (!Number.isFinite(normalizedFeePercent) || normalizedFeePercent < 0 || normalizedFeePercent > 100) {
    throw new AppError('La comisión contractual de IdentifiKte no es válida', 500, 'INVALID_PLATFORM_FEE');
  }
  const feeCents = percentageOfCents(baseCents, normalizedFeePercent);
  const mode = normalizePriceMode(pricingMode, { legacyDefault: true });
  const buyerCents = baseCents + (mode === PRICE_MODES.BASE_PLUS_PLATFORM_FEE ? feeCents : 0);
  return {
    pricingMode: mode,
    baseAmount: centsToAmount(baseCents, currency),
    feePercent: normalizedFeePercent,
    identifikteFeeAmount: centsToAmount(feeCents, currency),
    buyerTotal: centsToAmount(buyerCents, currency),
  };
}

function estimateOrganizerNet({ baseAmount, feePercent, pricingMode, mpRatePercent, vatPercent = 21, currency = 'ARS' }) {
  const quote = calculateTicketPrice({ baseAmount, feePercent, pricingMode, currency });
  const checkoutCents = roundCents(quote.buyerTotal, currency);
  const processingCents = percentageOfCents(checkoutCents, mpRatePercent);
  const vatCents = percentageOfCents(processingCents, vatPercent);
  const marketplaceCents = roundCents(quote.identifikteFeeAmount, currency);
  const netCents = checkoutCents - processingCents - vatCents - marketplaceCents;
  return {
    ...quote,
    mpProcessingEstimate: centsToAmount(processingCents, currency),
    mpVatEstimate: centsToAmount(vatCents, currency),
    organizerNetEstimate: centsToAmount(Math.max(0, netCents), currency),
    costsExceedBuyerTotal: netCents < 0,
    estimateOnly: true,
  };
}

function solveBasePriceForNet({ targetNet, feePercent, pricingMode, mpRatePercent, vatPercent = 21, maxAmount = 100000000, currency = 'ARS' }) {
  const targetCents = Number(targetNet) <= 0 ? 0 : roundCents(targetNet, currency);
  if (targetCents <= 0) return 0;
  let low = 0;
  let high = roundCents(maxAmount, currency);
  if (roundCents(estimateOrganizerNet({
    baseAmount: maxAmount, feePercent, pricingMode, mpRatePercent, vatPercent, currency,
  }).organizerNetEstimate, currency) < targetCents) return null;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const net = estimateOrganizerNet({
      baseAmount: centsToAmount(middle, currency), feePercent, pricingMode, mpRatePercent, vatPercent, currency,
    }).organizerNetEstimate;
    if (roundCents(net, currency) >= targetCents) high = middle;
    else low = middle + 1;
  }
  return centsToAmount(low, currency);
}

function resolveConfiguredTicket(tickets, selectedName) {
  if (!Array.isArray(tickets) || tickets.length === 0) return null;
  const activeTickets = Array.isArray(tickets) ? tickets.filter((ticket) => ticket?.active !== false) : [];
  if (!activeTickets.length) throw new AppError('No hay tipos de entrada disponibles.', 409, 'TICKET_TYPE_SOLD_OUT');
  const selected = activeTickets.find((ticket) => ticket.name === String(selectedName || '').trim());
  if (!selected) throw new AppError('Seleccioná un tipo de entrada disponible.', 400, 'INVALID_TICKET_TYPE');
  return selected;
}

module.exports = { PRICE_MODES, SUPPORTED_CURRENCIES, currencyFractionDigits, normalizePriceMode, calculateTicketPrice, estimateOrganizerNet, solveBasePriceForNet, resolveConfiguredTicket, roundCents, centsToAmount };
