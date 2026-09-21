const SOURCE_LABELS = Object.freeze({
  provider: 'Mercado Pago',
  mercadopago: 'Mercado Pago',
  bank_transfer: 'Transferencia',
  transfer: 'Transferencia',
  manual: 'Manual',
  complimentary: 'Cortesía',
  unknown: 'Sin determinar',
});

const normalizeSearchText = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase();

const getSchemaFields = (schema) => {
  if (Array.isArray(schema)) return schema.flatMap((section) => Array.isArray(section?.fields) ? section.fields : []);
  if (Array.isArray(schema?.fields)) return schema.fields;
  if (Array.isArray(schema?.sections)) return schema.sections.flatMap((section) => Array.isArray(section?.fields) ? section.fields : []);
  return [];
};

const hasTransferReceipt = (additionalData = {}, registrationFormSchema = null) => {
  const receiptFieldKeys = new Set(
    getSchemaFields(registrationFormSchema)
      .filter((field) => /(comprobante|receipt|payment[_-]?proof|proof|voucher|transferencia|transfer)/i.test(`${field?.label || ''} ${field?.key || ''}`))
      .map((field) => String(field.key))
  );

  return Object.entries(additionalData || {}).some(([key, value]) => {
    const keyLooksLikeReceipt = /(comprobante|receipt|payment[_-]?proof|proof|transferencia|transfer)/i.test(String(key));
    const serializedValue = typeof value === 'string' ? value : JSON.stringify(value || '');
    const valueLooksLikeReceipt = /(comprobante|receipt|payment[_-]?proof|proof|transferencia|transfer)/i.test(serializedValue);
    if (!keyLooksLikeReceipt && !valueLooksLikeReceipt && !receiptFieldKeys.has(String(key))) return false;
    return typeof value === 'string' ? value.trim().length > 0 : Boolean(value?.url || value?.path || value?.value || value);
  });
};

export function resolveRegistrationPaymentOrigin(registration = {}, registrationFormSchema = null) {
  const safeRegistration = registration && typeof registration === 'object' ? registration : {};
  const paymentMethod = normalizeSearchText(safeRegistration.payment_method);
  const provider = normalizeSearchText(safeRegistration.payment_provider);
  const explicitSource = normalizeSearchText(safeRegistration.registration_source);
  const amount = Number(safeRegistration.buyer_total ?? safeRegistration.ticket_price ?? 0);

  if (explicitSource === 'complimentary' || ['complimentary', 'press', 'invitation'].includes(paymentMethod)) return 'complimentary';
  if (paymentMethod === 'bank_transfer' || hasTransferReceipt(safeRegistration.additional_data, registrationFormSchema)) return 'bank_transfer';
  if (provider === 'manual' && amount === 0) return 'complimentary';
  if (explicitSource === 'manual' || provider === 'manual') return 'manual';
  if (explicitSource === 'provider' || (provider === 'mercadopago' && (safeRegistration.provider_payment_id || safeRegistration.provider_preference_id))) return 'provider';
  return 'unknown';
}

export function getRegistrationPaymentOriginLabel(registration, registrationFormSchema = null) {
  return SOURCE_LABELS[resolveRegistrationPaymentOrigin(registration, registrationFormSchema)] || SOURCE_LABELS.unknown;
}

export { SOURCE_LABELS };
