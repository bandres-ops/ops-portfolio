import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { safeProviderSnapshot, compareProviderPayment, retryDelaySeconds, MAX_ATTEMPTS } = require('../../src/services/paymentReconciliationService.js');

const registration = { id: 'registration-1', event_id: 'event-1', payment_status: 'pending', buyer_total: '10000.00', currency: 'ARS', mp_user_id: 'seller-1' };
const providerPayment = (overrides = {}) => ({
  id: 'payment-1', status: 'approved', status_detail: 'accredited', external_reference: 'registration-1',
  transaction_amount: 10000, currency_id: 'ARS', collector_id:  'seller-1', date_approved: '2026-10-19T10:00:00.000Z',
  money_release_date: '2026-10-20T10:00:00.000Z', transaction_details: { net_received_amount: 9400 },
  fee_details: [{ type: 'mercadopago_fee', amount: 400 }, { type: 'other', amount: 200 }],
  metadata: { event_id: 'event-1', registration_id: 'registration-1' }, ...overrides,
});

describe('payment reconciliation validation and snapshots', () => {
  it('accepts an approved payment only when amount, currency, reference, event, and seller match', () => {
    const result = compareProviderPayment({ registration, payment: providerPayment() });
    expect(result.matched).toBe(true);
    expect(result.discrepancies).toEqual([]);
    expect(result.mappedStatus).toBe('paid');
  });

  it('classifies amount, currency, and reference mismatches without approving', () => {
    const result = compareProviderPayment({ registration, payment: providerPayment({ external_reference: 'another-registration', transaction_amount: 10100, currency_id: 'USD' }) });
    expect(result.matched).toBe(false);
    expect(result.discrepancies).toEqual(expect.arrayContaining(['amount', 'currency', 'external_reference']));
  });

  it('keeps refunds and chargebacks out of automatic ticket recovery', () => {
    const paidRegistration = { ...registration, payment_status: 'paid' };
    const result = compareProviderPayment({ registration: paidRegistration, payment: providerPayment({ status: 'charged_back' }) });
    expect(result.discrepancies).toEqual(expect.arrayContaining(['provider_status', 'provider_terminal_status']));
  });

  it('persists only selected financial fields and excludes payer/card/token data', () => {
    const snapshot = safeProviderSnapshot(providerPayment({ payer: { email: 'private@example.test' }, card: { number: '4111111111111111' }, access_token: 'secret' }));
    expect(snapshot).toMatchObject({ id: 'payment-1', processor_fee: 400, net_received_amount: 9400, money_release_date: '2026-10-20T10:00:00.000Z' });
    expect(JSON.stringify(snapshot)).not.toMatch(/private@example|411111|secret/);
  });

  it('bounds exponential retries and the number of retry attempts', () => {
    expect(retryDelaySeconds(1)).toBe(60);
    expect(retryDelaySeconds(5)).toBe(960);
    expect(retryDelaySeconds(99)).toBe(6 * 60 * 60);
    expect(MAX_ATTEMPTS).toBe(6);
  });
});
