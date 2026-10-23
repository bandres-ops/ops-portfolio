import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  LEDGER_ENTRY_TYPES,
  appendLedgerEntry,
  reconcileProviderSnapshot,
  reconcileLedgerAgainstProvider,
  recordProviderPaymentEvent,
  recordReconciliationAdjustment,
} from '../../src/services/financialLedgerService';

describe('financial audit ledger', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('reconciles amount and currency without inventing processor fees', () => {
    const result = reconcileProviderSnapshot({
      registration: {
        event_id: 'event-1',
        buyer_total: '108.00',
        currency: 'ARS',
      },
      payment: {
        transaction_amount: 108,
        currency_id: 'ARS',
        fee_details: [{ type: 'other_fee', amount: 4 }],
      },
    });

    expect(result.matched).toBe(true);
    expect(result.processorFee).toBeNull();
    expect(result.mismatches).toEqual([]);
  });

  it('reports provider snapshot mismatches', () => {
    const result = reconcileProviderSnapshot({
      registration: { event_id: 'event-1', buyer_total: 108, currency: 'ARS' },
      payment: { transaction_amount: 100, currency_id: 'USD', metadata: { event_id: 'event-2' } },
    });

    expect(result.matched).toBe(false);
    expect(result.mismatches).toEqual(['amount', 'currency', 'event_id']);
  });

  it('is idempotent by append-only business key', async () => {
    const client = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [{ id: 'entry-1' }] })
        .mockResolvedValueOnce({ rows: [{ id: 'entry-1' }] }),
    };

    const first = await appendLedgerEntry({
      client,
      organizationId: 'org-1',
      eventId: 'event-1',
      registrationId: 'registration-1',
      provider: 'mercadopago',
      providerPaymentId: 'payment-1',
      currency: 'ARS',
      amount: 108,
      entryType: LEDGER_ENTRY_TYPES.PAYMENT_APPROVED,
      idempotencyKey: 'mercadopago:payment-1:payment_approved',
    });

    expect(first.created).toBe(true);
    expect(client.query.mock.calls[0][0]).toContain('ON CONFLICT (idempotency_key) DO NOTHING');
  });

  it('does not create a second entry for a repeated business key', async () => {
    const client = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: 'entry-existing', amount: '108.00' }] }),
    };
    const result = await appendLedgerEntry({
      client,
      organizationId: 'org-1',
      provider: 'mercadopago',
      providerPaymentId: 'payment-1',
      currency: 'ARS',
      amount: 108,
      entryType: LEDGER_ENTRY_TYPES.PAYMENT_APPROVED,
      idempotencyKey: 'mercadopago:payment-1:payment_approved',
    });
    expect(result).toMatchObject({ created: false, entry: { id: 'entry-existing' } });
    expect(client.query.mock.calls[1][0]).toContain('SELECT * FROM financial_ledger_entries');
    expect(client.query.mock.calls.some(([sql]) => /\bUPDATE\b|\bDELETE\b/i.test(sql))).toBe(false);
  });

  it('records approval and fee as separate immutable events', async () => {
    const client = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [{ id: 'payment-entry' }] })
        .mockResolvedValueOnce({ rows: [{ id: 'fee-entry' }] }),
    };

    const entries = await recordProviderPaymentEvent({
      client,
      registration: {
        id: 'registration-1',
        event_id: 'event-1',
        organization_id: 'org-1',
        buyer_total: 108,
        identifikte_fee_amount: 8,
        currency: 'ARS',
      },
      event: { id: 'event-1', organization_id: 'org-1' },
      payment: { id: 'payment-1', status: 'approved', currency_id: 'ARS' },
      providerEventId: 'webhook-1',
      providerPaymentId: 'payment-1',
      resolvedStatus: 'paid',
      processorFee: null,
    });

    expect(entries).toHaveLength(2);
    expect(client.query).toHaveBeenCalledTimes(2);
    expect(client.query.mock.calls[1][1][13]).toBe('requested');
    expect(client.query.mock.calls[1][1][14]).toBe(LEDGER_ENTRY_TYPES.PLATFORM_FEE);
    expect(client.query.mock.calls[0][1][12]).toBeNull();
  });

  it.each([
    ['refunded', LEDGER_ENTRY_TYPES.REFUND],
    ['charged_back', LEDGER_ENTRY_TYPES.CHARGEBACK],
    ['cancelled', LEDGER_ENTRY_TYPES.CANCELLATION],
  ])('records %s as a negative provider event', async (status, entryType) => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [{ id: 'entry-1' }] }) };

    await recordProviderPaymentEvent({
      client,
      registration: {
        id: 'registration-1',
        event_id: 'event-1',
        organization_id: 'org-1',
        buyer_total: 108,
        identifikte_fee_amount: 8,
        currency: 'ARS',
      },
      event: { id: 'event-1', organization_id: 'org-1' },
      payment: { id: 'payment-1', status, currency_id: 'ARS' },
      providerEventId: `webhook-${status}`,
      providerPaymentId: 'payment-1',
      resolvedStatus: status,
      processorFee: null,
    });

    expect(client.query.mock.calls[0][1][8]).toBe(-108);
    expect(client.query.mock.calls[0][1][11]).toBe(0);
    expect(client.query.mock.calls[0][1][13]).toBe('unknown');
    expect(client.query.mock.calls[0][1][14]).toBe(entryType);
  });

  it('reconciles provider amount against internal ledger without mutating anything', async () => {
    const client = {
      query: vi.fn().mockResolvedValue({ rows: [{
        internal_amount: '100.00',
        internal_platform_fee: '8.00',
        internal_currency: 'ARS',
        entry_count: 2,
      }] }),
    };

    await expect(reconcileLedgerAgainstProvider({
      client,
      organizationId: 'org-1',
      providerPaymentId: 'payment-1',
      providerAmount: 100,
      providerCurrency: 'ARS',
    })).resolves.toMatchObject({
      matched: true,
      mismatches: [],
      identifikte: { amount: 100, platformFee: 8, entryCount: 2 },
    });
    expect(client.query.mock.calls[0][0]).toContain('financial_ledger_entries');
    expect(client.query.mock.calls[0][0]).not.toMatch(/\b(UPDATE|DELETE)\b/i);
  });

  it('does not treat a provider mismatch as an automatic correction', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [{ internal_amount: '90', internal_currency: 'ARS', entry_count: 1 }] }) };
    const result = await reconcileLedgerAgainstProvider({
      client,
      organizationId: 'org-1',
      providerPaymentId: 'payment-1',
      providerAmount: 100,
      providerCurrency: 'USD',
    });
    expect(result.matched).toBe(false);
    expect(result.mismatches).toEqual(['amount', 'currency']);
    expect(client.query).toHaveBeenCalledTimes(1);
  });

  it('does not cross-sum ledger reconciliation amounts when rows carry different currencies', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [{
      internal_amount: null,
      internal_platform_fee: null,
      internal_currency: null,
      internal_mixed_currencies: true,
      internal_amounts_by_currency: [{ currency: 'ARS', amount: 100 }, { currency: 'USD', amount: 20 }],
      entry_count: 2,
    }] }) };

    const result = await reconcileLedgerAgainstProvider({
      client,
      organizationId: 'org-1',
      providerPaymentId: 'payment-1',
      providerAmount: 120,
      providerCurrency: 'ARS',
    });

    expect(result.matched).toBe(false);
    expect(result.mismatches).toEqual(['currency']);
    expect(result.identifikte).toMatchObject({ amount: null, currency: null, mixedCurrencies: true });
    expect(result.identifikte.amountsByCurrency).toEqual([
      { currency: 'ARS', amount: 100 },
      { currency: 'USD', amount: 20 },
    ]);
  });

  it('records an explicit reconciliation adjustment as a new append-only entry', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [{ id: 'adjustment-1' }] }) };
    await recordReconciliationAdjustment({
      client,
      organizationId: 'org-1',
      provider: 'mercadopago',
      providerPaymentId: 'payment-1',
      currency: 'ARS',
      amount: 2,
      reason: 'operator-approved correction',
      idempotencyKey: 'reconciliation:payment-1:1',
    });
    expect(client.query.mock.calls[0][1][14]).toBe(LEDGER_ENTRY_TYPES.RECONCILIATION_ADJUSTMENT);
    expect(client.query.mock.calls[0][1][18]).toContain('operator-approved correction');
  });
});
