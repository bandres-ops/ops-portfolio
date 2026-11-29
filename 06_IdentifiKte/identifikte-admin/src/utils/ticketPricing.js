export const PRICE_MODES = Object.freeze({
  FINAL: 'final_price',
  BASE_PLUS_PLATFORM_FEE: 'base_plus_platform_fee',
});

const SUPPORTED_CURRENCIES = Object.freeze(['ARS', 'USD', 'EUR', 'MXN', 'CLP', 'COP']);
export const currencyFractionDigits = (currency = 'ARS') => {
  const normalized = String(currency || 'ARS').toUpperCase();
  if (!SUPPORTED_CURRENCIES.includes(normalized)) throw new RangeError(`La moneda ${normalized} no está habilitada para checkout.`);
  // Explicit checkout precision must not depend on runtime ICU metadata.
  return ['CLP', 'COP'].includes(normalized) ? 0 : 2;
};
const scaleFor = (currency) => 10 ** fractionDigits(currency);
const fractionDigits = (currency = 'ARS') => currencyFractionDigits(currency);
const cents = (value, currency) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) throw new RangeError('El importe debe ser un número positivo o cero.');
  const scale = scaleFor(currency);
  const minor = Math.round(numeric * scale);
  if (!Number.isSafeInteger(minor) || Math.abs(numeric - minor / scale) > 1e-9) {
    throw new RangeError(`El importe tiene más decimales de los permitidos para ${String(currency).toUpperCase()}.`);
  }
  return minor;
};
const amount = (value, currency) => Number((value / scaleFor(currency)).toFixed(fractionDigits(currency)));
const fee = (value, percent) => Math.round((value * Number(percent || 0)) / 100);

export function estimateTicketPrice({ baseAmount, addonAmount = 0, discountAmount = 0, currency = 'ARS', feePercent, pricingMode, mpRatePercent, vatPercent = 21 }) {
  const scaleCurrency = String(currency || 'ARS').toUpperCase();
  const grossBeforeDiscount = Math.max(0, cents(baseAmount, scaleCurrency) + cents(addonAmount, scaleCurrency));
  const discount = Math.min(grossBeforeDiscount, Math.max(0, cents(discountAmount, scaleCurrency)));
  const base = grossBeforeDiscount - discount;
  const commissionRate = Number(feePercent ?? 0);
  if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 100) {
    throw new RangeError('La comisión contractual no está dentro del rango permitido.');
  }
  const platformFee = fee(base, commissionRate);
  const buyerTotal = base + (pricingMode === PRICE_MODES.BASE_PLUS_PLATFORM_FEE ? platformFee : 0);
  const mpCost = fee(buyerTotal, mpRatePercent);
  const vatKnown = vatPercent != null && Number.isFinite(Number(vatPercent)) && Number(vatPercent) >= 0 && Number(vatPercent) <= 100;
  const mpVat = vatKnown ? fee(mpCost, vatPercent) : null;
  const netCents = vatKnown ? buyerTotal - platformFee - mpCost - mpVat : null;
  return {
    baseAmount: amount(cents(baseAmount, scaleCurrency), scaleCurrency),
    addonAmount: amount(cents(addonAmount, scaleCurrency), scaleCurrency),
    discountAmount: amount(discount, scaleCurrency),
    chargeableAmount: amount(base, scaleCurrency),
    platformFee: amount(platformFee, scaleCurrency),
    buyerTotal: amount(buyerTotal, scaleCurrency),
    mpCost: amount(mpCost, scaleCurrency),
    mpVat: mpVat == null ? null : amount(mpVat, scaleCurrency),
    organizerNet: netCents == null ? null : amount(Math.max(0, netCents), scaleCurrency),
    vatKnown,
    costsExceedBuyerTotal: netCents != null && netCents < 0,
  };
}

export function priceForTargetNet({ targetNet, addonAmount = 0, discountAmount = 0, currency = 'ARS', feePercent, pricingMode, mpRatePercent, vatPercent = 21 }) {
  if (vatPercent == null || !Number.isFinite(Number(vatPercent))) return null;
  const target = Number(targetNet) <= 0 ? 0 : cents(targetNet, currency);
  if (target <= 0) return 0;
  let low = 0;
  let high = 10000000000;
  const netAt = (base) => cents(estimateTicketPrice({
    baseAmount: amount(base, currency), addonAmount, discountAmount, currency, feePercent, pricingMode, mpRatePercent, vatPercent,
  }).organizerNet, currency);
  if (netAt(high) < target) return null;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (netAt(mid) >= target) high = mid;
    else low = mid + 1;
  }
  return amount(low, currency);
}
