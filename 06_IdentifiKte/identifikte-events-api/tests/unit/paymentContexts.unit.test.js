import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PAYMENT_CONTEXTS, WEBHOOK_RECEIPT_DOMAINS } = require('../../src/services/paymentContexts.js');

describe('Mercado Pago payment contexts', () => {
  it('keeps ticketing and SaaS webhook namespaces distinct', () => {
    expect(PAYMENT_CONTEXTS.TICKETING).not.toBe(PAYMENT_CONTEXTS.SAAS_BILLING);
    expect(WEBHOOK_RECEIPT_DOMAINS.ticketing).toBe('ticket_sales');
    expect(WEBHOOK_RECEIPT_DOMAINS.saas_billing).toBe('saas_billing');
  });
});
