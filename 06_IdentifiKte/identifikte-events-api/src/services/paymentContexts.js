// Mercado Pago is used by two independent financial bounded contexts.
// Keep these values centralized so a webhook receipt or future integration
// cannot silently fall back to the other context.
const PAYMENT_CONTEXTS = Object.freeze({
  TICKETING: 'ticketing',
  SAAS_BILLING: 'saas_billing',
});

const WEBHOOK_RECEIPT_DOMAINS = Object.freeze({
  [PAYMENT_CONTEXTS.TICKETING]: 'ticket_sales',
  [PAYMENT_CONTEXTS.SAAS_BILLING]: 'saas_billing',
});

module.exports = {
  PAYMENT_CONTEXTS,
  WEBHOOK_RECEIPT_DOMAINS,
};
