import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { processPayment } = require('../../src/services/billing/billingService');
const createCheckoutMock = vi.fn();

const invoice = {
  id: 'invoice-1',
  organization_id: 'org-1',
  amount: '1200.00',
  currency: 'ARS',
  status: 'draft',
  description: 'Plan Pro',
  payer_email: 'owner@example.com',
};

const makePayment = (overrides = {}) => ({
  id: 'payment-1',
  organization_id: invoice.organization_id,
  invoice_id: invoice.id,
  status: 'pending',
  metadata: {
    checkout_attempt_id: `saas-checkout:${invoice.id}`,
    checkout_state: 'reserved',
    external_reference: invoice.id,
    invoice_id: invoice.id,
    organization_id: invoice.organization_id,
    is_saas_billing: true,
  },
  ...overrides,
});

const setupDatabase = ({ finalizeFailure = false, initialPayment = null, invoiceCurrency = invoice.currency } = {}) => {
  let payment = initialPayment;
  let transactionActive = false;
  const transactionSnapshots = [];

  const client = {
    query: vi.fn(async (sql, params) => {
      const text = String(sql);
      transactionSnapshots.push({ text, transactionActive });

      if (text.includes('FROM invoices WHERE')) return { rows: [{ ...invoice, currency: invoiceCurrency }] };
      if (text.includes('FROM payments') && text.includes('metadata->>')) return { rows: payment ? [payment] : [] };
      if (text.includes('FROM payments WHERE id')) return { rows: payment ? [payment] : [] };
      if (text.includes('INSERT INTO payments')) {
        payment = makePayment();
        return { rows: [payment] };
      }
      if (text.includes('UPDATE payments') && text.includes('RETURNING')) {
        if (finalizeFailure && text.includes('SET metadata = $2::jsonb')) {
          throw new Error('finalize database failure');
        }
        const metadataParam = text.includes("$2 = 'failed'") ? params?.[2] : params?.[1];
        const nextMetadata = typeof metadataParam === 'string' ? JSON.parse(metadataParam) : {};
        payment = { ...payment, metadata: nextMetadata };
        if (params?.[1] && text.includes("$2 = 'failed'")) {
          payment = { ...payment, status: params[1] === 'failed' ? 'failed' : payment.status };
        }
        return { rows: [payment] };
      }
      if (text.includes('SELECT COALESCE')) return { rows: [{ payer_email: invoice.payer_email }] };
      if (text.includes('UPDATE invoices')) return { rows: [] };
      if (text.includes('SELECT * FROM payments WHERE id')) return { rows: [payment] };
      return { rows: [] };
    }),
  };

  const transaction = vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_organizationId, callback) => {
    transactionActive = true;
    try {
      return await callback(client);
    } finally {
      transactionActive = false;
    }
  });

  return { client, transaction, transactionSnapshots, getPayment: () => payment, isTransactionActive: () => transactionActive };
};

beforeEach(() => {
  vi.clearAllMocks();
  createCheckoutMock.mockResolvedValue({
    preferenceId: 'pref-1',
    checkoutUrl: 'https://mp.example/checkout/pref-1',
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SaaS billing checkout orchestration', () => {
  it('refuses to charge a legacy invoice whose currency is unknown', async () => {
    const state = setupDatabase({ invoiceCurrency: null });

    await expect(processPayment({ organizationId: invoice.organization_id, invoiceId: invoice.id, adapter: { createCheckout: createCheckoutMock } }))
      .rejects.toMatchObject({ code: 'INVOICE_CURRENCY_REQUIRED' });

    expect(createCheckoutMock).not.toHaveBeenCalled();
    expect(state.client.query).toHaveBeenCalledTimes(1);
  });

  it('calls Mercado Pago after TX #1 has committed and finalizes in TX #2', async () => {
    const state = setupDatabase();

    const result = await processPayment({ organizationId: invoice.organization_id, invoiceId: invoice.id, adapter: { createCheckout: createCheckoutMock } });

    expect(createCheckoutMock).toHaveBeenCalledOnce();
    expect(state.isTransactionActive()).toBe(false);
    expect(result.preferenceId).toBe('pref-1');
    expect(result.status).toBe('checkout_created');
    expect(state.transaction).toHaveBeenCalledTimes(2);
    expect(createCheckoutMock.mock.calls[0][1]).toMatchObject({
      organization_id: invoice.organization_id,
      invoiceId: invoice.id,
      checkoutAttemptId: `saas-checkout:${invoice.id}`,
      externalReference: invoice.id,
    });
  });

  it('does not create a second provider checkout while the first attempt is in progress', async () => {
    const state = setupDatabase();
    let releaseProvider;
    createCheckoutMock.mockImplementationOnce(() => new Promise((resolve) => {
      releaseProvider = () => resolve({ preferenceId: 'pref-1', checkoutUrl: 'https://mp.example/pref-1' });
    }));

    const first = processPayment({ organizationId: invoice.organization_id, invoiceId: invoice.id, adapter: { createCheckout: createCheckoutMock } });
    await vi.waitFor(() => expect(createCheckoutMock).toHaveBeenCalledOnce());

    const second = await processPayment({ organizationId: invoice.organization_id, invoiceId: invoice.id, adapter: { createCheckout: createCheckoutMock } });
    expect(second.status).toBe('checkout_pending');
    expect(second.checkoutUrl).toBeNull();
    expect(createCheckoutMock).toHaveBeenCalledOnce();

    releaseProvider();
    await first;
    expect(state.getPayment().metadata.preference_id).toBe('pref-1');
  });

  it('marks a network timeout as reconciliation-required instead of blindly retrying', async () => {
    const state = setupDatabase();
    createCheckoutMock.mockRejectedValueOnce(new Error('network timeout'));

    const first = await processPayment({ organizationId: invoice.organization_id, invoiceId: invoice.id, adapter: { createCheckout: createCheckoutMock } });
    expect(first.status).toBe('checkout_reconciliation_required');
    expect(first.requiresReconciliation).toBe(true);

    const second = await processPayment({ organizationId: invoice.organization_id, invoiceId: invoice.id, adapter: { createCheckout: createCheckoutMock } });
    expect(second.status).toBe('checkout_reconciliation_required');
    expect(createCheckoutMock).toHaveBeenCalledOnce();
    expect(state.getPayment().metadata.checkout_state).toBe('reconciliation_required');
  });

  it('keeps provider success recoverable when local finalization fails', async () => {
    const state = setupDatabase({ finalizeFailure: true });

    await expect(processPayment({ organizationId: invoice.organization_id, invoiceId: invoice.id, adapter: { createCheckout: createCheckoutMock } }))
      .rejects.toThrow('finalize database failure');

    expect(state.getPayment().metadata.checkout_state).toBe('reconciliation_required');
    expect(createCheckoutMock).toHaveBeenCalledOnce();
  });

  it('keeps a recent reservation in progress without attempting recovery', async () => {
    const state = setupDatabase({
      initialPayment: makePayment({ updated_at: new Date().toISOString() }),
    });

    const result = await processPayment({
      organizationId: invoice.organization_id,
      invoiceId: invoice.id,
      adapter: {
        createCheckout: createCheckoutMock,
        findCheckoutByExternalReference: vi.fn(),
      },
    });

    expect(result.status).toBe('checkout_pending');
    expect(createCheckoutMock).not.toHaveBeenCalled();
    expect(state.transaction).toHaveBeenCalledOnce();
  });

  it('repairs a stale reservation from an existing provider preference', async () => {
    const staleAt = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const state = setupDatabase({
      initialPayment: makePayment({
        updated_at: staleAt,
        metadata: { ...makePayment().metadata, reserved_at: staleAt },
      }),
    });
    const findCheckout = vi.fn().mockResolvedValue({
      preferenceId: 'pref-existing',
      checkoutUrl: 'https://mp.example/existing',
    });

    const result = await processPayment({
      organizationId: invoice.organization_id,
      invoiceId: invoice.id,
      adapter: { createCheckout: createCheckoutMock, findCheckoutByExternalReference: findCheckout },
    });

    expect(findCheckout).toHaveBeenCalledWith(invoice.id, `saas-checkout:${invoice.id}`);
    expect(createCheckoutMock).not.toHaveBeenCalled();
    expect(result.preferenceId).toBe('pref-existing');
    expect(state.getPayment().metadata.preference_id).toBe('pref-existing');
  });

  it('creates once after a stale reservation is proven absent by the provider', async () => {
    const staleAt = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const state = setupDatabase({
      initialPayment: makePayment({
        updated_at: staleAt,
        metadata: { ...makePayment().metadata, reserved_at: staleAt },
      }),
    });
    const findCheckout = vi.fn().mockImplementation(async () => {
      expect(state.isTransactionActive()).toBe(false);
      return null;
    });
    createCheckoutMock.mockImplementationOnce(async () => {
      expect(state.isTransactionActive()).toBe(false);
      return { preferenceId: 'pref-1', checkoutUrl: 'https://mp.example/checkout/pref-1' };
    });

    const result = await processPayment({
      organizationId: invoice.organization_id,
      invoiceId: invoice.id,
      adapter: { createCheckout: createCheckoutMock, findCheckoutByExternalReference: findCheckout },
    });

    expect(findCheckout).toHaveBeenCalledOnce();
    expect(createCheckoutMock).toHaveBeenCalledOnce();
    expect(result.preferenceId).toBe('pref-1');
    expect(state.getPayment().metadata.preference_id).toBe('pref-1');
  });

  it('does not recreate when stale provider lookup is ambiguous or unavailable', async () => {
    const staleAt = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const state = setupDatabase({
      initialPayment: makePayment({
        updated_at: staleAt,
        metadata: { ...makePayment().metadata, reserved_at: staleAt },
      }),
    });
    const findCheckout = vi.fn().mockRejectedValue(new Error('provider lookup timeout'));

    const result = await processPayment({
      organizationId: invoice.organization_id,
      invoiceId: invoice.id,
      adapter: { createCheckout: createCheckoutMock, findCheckoutByExternalReference: findCheckout },
    });

    expect(result.status).toBe('checkout_reconciliation_required');
    expect(createCheckoutMock).not.toHaveBeenCalled();
    expect(state.getPayment().metadata.checkout_state).toBe('reconciliation_required');
  });

  it('does not create a new preference when provider lookup is ambiguous', async () => {
    const staleAt = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const state = setupDatabase({
      initialPayment: makePayment({
        updated_at: staleAt,
        metadata: { ...makePayment().metadata, reserved_at: staleAt },
      }),
    });
    const findCheckout = vi.fn().mockResolvedValue({ ambiguous: true });

    const result = await processPayment({
      organizationId: invoice.organization_id,
      invoiceId: invoice.id,
      adapter: { createCheckout: createCheckoutMock, findCheckoutByExternalReference: findCheckout },
    });

    expect(result.status).toBe('checkout_reconciliation_required');
    expect(createCheckoutMock).not.toHaveBeenCalled();
    expect(state.getPayment().metadata.checkout_state).toBe('reconciliation_required');
  });
});
