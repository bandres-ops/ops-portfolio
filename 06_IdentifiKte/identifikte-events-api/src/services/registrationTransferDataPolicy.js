const KEEP_KEYS = new Set(['mp_status', 'payment_id', 'provider_payment_id', 'buyer_total', 'refund_request', 'ticket_type']);
const SENSITIVE_PATTERN = /(medical|health|allerg|medication|emergency|accessib|diet|document|dni|passport|address|phone|email|name|birth|waiver|consent|file|upload|password)/i;

const classifyTransferField = (key) => {
  const normalized = String(key || '').trim().toLowerCase();
  if (KEEP_KEYS.has(normalized)) return 'KEEP_INTERNAL_ONLY';
  if (normalized === 'ticket_type' || normalized.startsWith('route_') || normalized.startsWith('group_')) return 'EVENT_TICKET_DATA';
  if (SENSITIVE_PATTERN.test(normalized)) return 'SENSITIVE_HOLDER_DATA';
  return 'HOLDER_PERSONAL_DATA';
};

const buildTransferDataTransition = (additionalData) => {
  const source = additionalData && typeof additionalData === 'object' && !Array.isArray(additionalData)
    ? additionalData
    : {};
  const currentData = {};
  const historicalData = {};
  for (const [key, value] of Object.entries(source)) {
    const category = classifyTransferField(key);
    historicalData[key] = value;
    if (category === 'KEEP_INTERNAL_ONLY' || category === 'EVENT_TICKET_DATA') currentData[key] = value;
  }
  return {
    currentData,
    historicalData,
    requiresProfileCompletion: Object.keys(source).some((key) => !KEEP_KEYS.has(String(key).toLowerCase())),
  };
};

module.exports = { classifyTransferField, buildTransferDataTransition };
