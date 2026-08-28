const SOURCE_LABELS = Object.freeze({
  provider: 'Mercado Pago',
  mercadopago: 'Mercado Pago',
  bank_transfer: 'Transferencia',
  transfer: 'Transferencia',
  manual: 'Manual',
  complimentary: 'Cortesía',
  unknown: 'Sin determinar',
});

const hasTransferReceipt = (additionalData = {}) => Object.entries(additionalData || {}).some(([key, value]) => {
  const keyLooksLikeReceipt = /(comprobante|receipt|payment[_-]?proof|proof|transferencia|transfer)/i.test(String(key));
  const serializedValue = typeof value === 'string' ? value : JSON.stringify(value || '');
  const valueLooksLikeReceipt = /(comprobante|receipt|payment[_-]?proof|proof|transferencia|transfer)/i.test(serializedValue);
  if (!keyLooksLikeReceipt && !valueLooksLikeReceipt) return false;
  return typeof value === 'string' ? value.trim().length > 0 : Boolean(value?.url || value?.path || value?.value || value);
});

export function resolveRegistrationPaymentOrigin(registration = {}) {
  const safeRegistration = registration && typeof registration === 'object' ? registration : {};
  const paymentMethod = String(safeRegistration.payment_method || '').toLowerCase();
  const provider = String(safeRegistration.payment_provider || '').toLowerCase();
  const explicitSource = String(safeRegistration.registration_source || '').toLowerCase();
  const amount = Number(safeRegistration.buyer_total ?? safeRegistration.ticket_price ?? 0);

  if (paymentMethod === 'bank_transfer' || hasTransferReceipt(safeRegistration.additional_data)) return 'bank_transfer';
  if (explicitSource === 'complimentary' || ['complimentary', 'press', 'invitation'].includes(paymentMethod) || (provider === 'manual' && amount === 0)) return 'complimentary';
  if (explicitSource === 'manual' || provider === 'manual') return 'manual';
  if (explicitSource === 'provider' || (provider === 'mercadopago' && (safeRegistration.provider_payment_id || safeRegistration.provider_preference_id))) return 'provider';
  return 'unknown';
}

export function getRegistrationPaymentOriginLabel(registration) {
  return SOURCE_LABELS[resolveRegistrationPaymentOrigin(registration)] || SOURCE_LABELS.unknown;
}

export { SOURCE_LABELS };
