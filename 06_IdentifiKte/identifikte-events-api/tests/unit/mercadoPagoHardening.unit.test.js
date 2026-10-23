import { describe, expect, it } from 'vitest';
import { normalizeCaseSnapshot, normalizeDisputeStatus } from '../../src/services/paymentDisputeService';
import { requestHash } from '../../src/services/ticketCheckoutPreferenceService';

describe('Mercado Pago P2 hardening contracts', () => {
  it('normalizes only provider-backed dispute statuses and leaves ambiguous resolutions unknown', () => {
    expect(normalizeDisputeStatus({ status: 'pending' })).toBe('open');
    expect(normalizeDisputeStatus({ status: 'in_review' })).toBe('under_review');
    expect(normalizeDisputeStatus({ status: 'odd_status', resolution: 'unmapped' })).toBe('unknown');
  });

  it('keeps dispute IDs separate from related payment IDs', () => {
    const snapshot = normalizeCaseSnapshot({
      resource: { id: 'claim-42', resource: 'payment', resource_id: 123, status: 'pending' },
      caseType: 'claim', notifiedCaseId: 'claim-42', source: 'webhook',
    });
    expect(snapshot.case_id).toBe('claim-42');
    expect(snapshot.payment_id).toBe('123');
    expect(snapshot.hash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('binds a checkout preference attempt to tenant, event, amount, currency, and fee snapshot', () => {
    const base = {
      registration: { id: 'registration-1', organization_id: 'org-1' },
      event: { id: 'event-1' }, amount: 108, currencyId: 'ARS', marketplaceFeeAmount: 8,
    };
    expect(requestHash(base)).toHaveLength(64);
    expect(requestHash(base)).toBe(requestHash(base));
    expect(requestHash({ ...base, marketplaceFeeAmount: 7 })).not.toBe(requestHash(base));
  });
});
