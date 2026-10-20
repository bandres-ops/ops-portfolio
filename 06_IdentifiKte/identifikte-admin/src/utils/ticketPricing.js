export const PRICE_MODES = Object.freeze({
  FINAL: 'final_price',
  BASE_PLUS_PLATFORM_FEE: 'base_plus_platform_fee',
});

const cents = (amount) => Math.round((Number(amount) || 0) * 100);
const amount = (value) => Number((value / 100).toFixed(2));
const fee = (value, percent) => Math.round((value * Number(percent || 0)) / 100);

export function estimateTicketPrice({ baseAmount, feePercent, pricingMode, mpRatePercent, vatPercent = 21 }) {
  const base = Math.max(0, cents(baseAmount));
  const commissionRate = Number(feePercent ?? 0);
  if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 100) {
    throw new RangeError('La comisión contractual no está dentro del rango permitido.');
  }
  const platformFee = fee(base, commissionRate);
  const buyerTotal = base + (pricingMode === PRICE_MODES.BASE_PLUS_PLATFORM_FEE ? platformFee : 0);
  const mpCost = fee(buyerTotal, mpRatePercent);
  const mpVat = fee(mpCost, vatPercent);
  const netCents = buyerTotal - platformFee - mpCost - mpVat;
  return {
    baseAmount: amount(base),
    platformFee: amount(platformFee),
    buyerTotal: amount(buyerTotal),
    mpCost: amount(mpCost),
    mpVat: amount(mpVat),
    organizerNet: amount(Math.max(0, netCents)),
    costsExceedBuyerTotal: netCents < 0,
  };
}

export function priceForTargetNet({ targetNet, feePercent, pricingMode, mpRatePercent, vatPercent = 21 }) {
  const target = cents(targetNet);
  if (target <= 0) return 0;
  let low = 0;
  let high = 10000000000;
  const netAt = (base) => cents(estimateTicketPrice({
    baseAmount: amount(base), feePercent, pricingMode, mpRatePercent, vatPercent,
  }).organizerNet);
  if (netAt(high) < target) return null;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (netAt(mid) >= target) high = mid;
    else low = mid + 1;
  }
  return amount(low);
}
