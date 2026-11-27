const { AppError } = require('../../middleware/errorHandler');
const { SUPPORTED_BILLING_CURRENCIES } = require('./currencies');

const minorUnits = (value) => {
  if (!['string', 'number'].includes(typeof value)) return null;
  if (String(value).length > 32) return null;
  const match = /^(\d+)(?:\.(\d{1,2})0*)?$/.exec(String(value).trim());
  if (!match) return null;
  const units = BigInt(match[1]) * 100n + BigInt((match[2] || '').padEnd(2, '0'));
  return units <= BigInt(Number.MAX_SAFE_INTEGER) ? units : null;
};

const assertInvoicePayment = (invoice, payment) => {
  const currency = String(payment.currency_id || '').trim().toUpperCase();
  if (!currency) throw new AppError('El pago no incluyó moneda.', 502, 'SAAS_PAYMENT_CURRENCY_MISSING');
  if (!SUPPORTED_BILLING_CURRENCIES.includes(currency) || invoice.currency !== currency) {
    throw new AppError('La moneda del pago no coincide con la factura.', 409, 'SAAS_PAYMENT_CURRENCY_MISMATCH');
  }
  const expected = minorUnits(invoice.amount);
  const actual = minorUnits(payment.transaction_amount);
  if (expected === null || actual === null || expected !== actual) {
    throw new AppError('El importe del pago no coincide con la factura.', 409, 'SAAS_PAYMENT_AMOUNT_MISMATCH');
  }
  if (payment.metadata?.organization_id && String(payment.metadata.organization_id) !== String(invoice.organization_id)) {
    throw new AppError('La referencia del pago no coincide.', 409, 'SAAS_PAYMENT_REFERENCE_MISMATCH');
  }
};

const canApplyPayment = (existing, status, payment) => {
  if (!existing) return true;
  const previous = existing.status === 'success' ? 'paid' : existing.status;
  if (previous === status) return false;
  if (previous === 'charged_back') return false;
  if (previous === 'refunded') return status === 'charged_back';
  if (previous === 'paid' && !['refunded', 'charged_back'].includes(status)) return false;
  const before = Date.parse(existing.metadata?.provider_updated_at);
  const after = Date.parse(payment.date_last_updated);
  return !(Number.isFinite(before) && Number.isFinite(after) && after < before);
};

const assertPaymentReference = (existing, invoiceId, organizationId) => {
  if (existing && (String(existing.invoice_id) !== String(invoiceId) || String(existing.organization_id) !== String(organizationId))) {
    throw new AppError('La referencia del pago no coincide.', 409, 'SAAS_PAYMENT_REFERENCE_MISMATCH');
  }
};

module.exports = { minorUnits, assertInvoicePayment, canApplyPayment, assertPaymentReference };
