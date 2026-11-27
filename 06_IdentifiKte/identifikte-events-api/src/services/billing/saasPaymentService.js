const { AppError } = require('../../middleware/errorHandler');
const { mapMercadoPagoStatus } = require('../mercadoPagoService');
const { fetchMpEntity } = require('./saasProviderService');
const repository = require('../../repositories/saasPaymentRepository');
const { assertInvoicePayment, canApplyPayment, assertPaymentReference } = require('./saasPaymentValidation');

const handlePayment = async (client, paymentId) => {
  const payment = await fetchMpEntity(`/v1/payments/${encodeURIComponent(paymentId)}`);
  if (String(payment.id) !== String(paymentId)) throw new AppError('El proveedor devolvió otro pago.', 502, 'SAAS_PAYMENT_REFERENCE_MISMATCH');
  const status = mapMercadoPagoStatus(payment.status);
  const existing = await repository.findPayment(client, String(payment.id));
  const oneOff = payment.metadata?.is_saas_billing;
  let context;
  if (oneOff) {
    if (!payment.metadata.invoice_id) return;
    context = { invoice: await repository.findInvoice(client, payment.metadata.invoice_id) };
  } else context = await repository.recurringInvoice(client, payment, existing);
  if (!context?.invoice) return;
  const { invoice, subscription } = context;
  assertPaymentReference(existing, invoice.id, invoice.organization_id);
  assertInvoicePayment(invoice, payment);
  if (!canApplyPayment(existing, status, payment)) return;
  const renewalApplied = Boolean(existing?.metadata?.subscription_renewal_applied || existing?.status === 'paid');
  const extend = Boolean(subscription && status === 'paid' && !renewalApplied);
  const metadata = {
    provider_status: payment.status, invoice_id: invoice.id, organization_id: invoice.organization_id,
    is_saas_billing: Boolean(oneOff), provider_updated_at: payment.date_last_updated || null,
    ...(subscription ? { subscription_renewal_applied: renewalApplied || extend } : {}),
  };
  await repository.storePayment(client, { invoice, payment, existing, status, metadata });
  await repository.updateInvoice(client, invoice, status, existing);
  if (extend) await repository.extendSubscription(client, subscription);
};

module.exports = { handlePayment };
