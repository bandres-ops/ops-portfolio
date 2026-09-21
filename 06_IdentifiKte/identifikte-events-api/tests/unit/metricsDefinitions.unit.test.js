import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { calculateRegistrationMetrics, providerSale, manualSale, bankTransferSale, complimentaryRegistration, registrationSource, transferReceiptEvidence, reportableRegistrationValue, METRIC_DEFINITIONS } = require('../../src/services/metricsDefinitions.js');

describe('canonical registration metric semantics', () => {
  it('exposes separate SQL predicates for provider, manual and complimentary sources', () => {
    expect(providerSale()).toContain("registration_source");
    expect(manualSale()).toContain("= 'manual'");
    expect(bankTransferSale()).toContain("= 'bank_transfer'");
    expect(complimentaryRegistration()).toContain("= 'complimentary'");
  });

  it('counts paid manual and transfer registrations even when legacy amount fields are zero', () => {
    expect(manualSale()).toContain("payment_status IN ('paid', 'manual_approved')");
    expect(manualSale()).not.toContain(' > 0');
    expect(bankTransferSale()).toContain("payment_status IN ('paid', 'manual_approved')");
    expect(bankTransferSale()).not.toContain(' > 0');
  });
  it('does not classify a manual transfer receipt as a payment provider', () => {
    const expression = registrationSource();
    expect(expression).toContain("payment_method, '')) IN ('bank_transfer'");
    expect(expression).toContain("registration_source, '')) IN ('bank_transfer', 'transfer', 'transferencia')");
    expect(expression).toContain("'bank_transfer'");
    expect(expression).toContain("ELSE 'unknown'");
  });
  it('keeps explicit manual registrations manual even if their data includes transfer wording', () => {
    const expression = registrationSource('r', 'e');
    expect(expression.indexOf("registration_source, '')) = 'manual'")).toBeLessThan(expression.indexOf("payment_method, '')) IN ('bank_transfer'"));
    expect(reportableRegistrationValue('r', 'e')).toContain('THEN COALESCE(r.buyer_total, r.ticket_price, 0)');
  });
  it('detects uploaded payment evidence even when historical provider metadata differs', () => {
    const expression = registrationSource();
    expect(expression).toContain("additional_data");
    expect(expression).toContain('payment[_-]?proof');
    expect(expression).not.toContain("payment_provider = 'manual' AND ${alias}.additional_data");
  });
  it('matches generic upload URLs against the event form field labelled as a receipt', () => {
    const expression = registrationSource('r', 'e');
    expect(expression).toContain("r.additional_data");
    expect(expression).toContain("e.registration_form_schema");
    expect(expression).toContain("/uploads/");
    expect(transferReceiptEvidence('r', 'e')).toContain("e.registration_form_schema");
  });
  it('distinguishes a paid sold ticket from its financial amounts', () => {
    expect(calculateRegistrationMetrics({
      payment_status: 'paid',
      base_amount: 100,
      buyer_total: 108,
      identifikte_fee_amount: 8,
      checked_in: false,
    })).toEqual({
      paidRegistration: true,
      soldTicket: true,
      checkIn: false,
      grossTicketValue: 100,
      buyerTotal: 108,
      identifiKteRevenue: 8,
    });
  });

  it('does not count a zero-value paid registration as a sold ticket', () => {
    const metrics = calculateRegistrationMetrics({
      payment_status: 'paid',
      base_amount: 0,
      buyer_total: 0,
      checked_in: true,
    });

    expect(metrics.paidRegistration).toBe(true);
    expect(metrics.soldTicket).toBe(false);
    expect(metrics.checkIn).toBe(true);
    expect(metrics.grossTicketValue).toBe(0);
  });

  it('treats legacy manual approvals as paid registrations for financial reporting', () => {
    expect(calculateRegistrationMetrics({ payment_status: 'manual_approved', ticket_price: 150 })).toMatchObject({
      paidRegistration: true,
      soldTicket: true,
      buyerTotal: 150,
    });
  });

  it('does not recognize pending or refunded registrations as paid sales', () => {
    for (const payment_status of ['pending', 'refunded']) {
      expect(calculateRegistrationMetrics({
        payment_status,
        base_amount: 100,
        buyer_total: 108,
      })).toMatchObject({
        paidRegistration: false,
        soldTicket: false,
        grossTicketValue: 0,
        buyerTotal: 0,
        identifiKteRevenue: 0,
      });
    }
  });

  it('uses the historical ticket_price fallback without inventing an Order entity', () => {
    expect(calculateRegistrationMetrics({
      payment_status: 'paid',
      ticket_price: 150,
    })).toMatchObject({
      paidRegistration: true,
      soldTicket: true,
      grossTicketValue: 150,
      buyerTotal: 150,
    });
  });

  it('documents the current registration-as-ticket and attendee model', () => {
    expect(METRIC_DEFINITIONS.registration).toContain('registrations');
    expect(METRIC_DEFINITIONS.ticket).toContain('no existe');
    expect(METRIC_DEFINITIONS.attendee).toContain('registration');
  });

  it('keeps paid, sold, gross value, buyer total and platform revenue distinct', () => {
    const metrics = calculateRegistrationMetrics({ payment_status: 'paid', base_amount: 100, buyer_total: 108, identifikte_fee_amount: 8 });
    expect(metrics).toMatchObject({ paidRegistration: true, soldTicket: true, grossTicketValue: 100, buyerTotal: 108, identifiKteRevenue: 8 });
  });

  it('does not treat cancelled, chargeback or refunded records as paid analytics', () => {
    for (const payment_status of ['cancelled', 'charged_back', 'chargeback', 'refunded']) {
      expect(calculateRegistrationMetrics({ payment_status, ticket_price: 100 })).toMatchObject({ paidRegistration: false, soldTicket: false, buyerTotal: 0, identifiKteRevenue: 0 });
    }
  });
});
