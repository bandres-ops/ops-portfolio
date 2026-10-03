import { describe, expect, it, vi } from 'vitest';

const { generateInvoice } = require('../../src/services/billing/billingService');

describe('SaaS invoice currency', () => {
  it('persists the explicit transaction currency for a new invoice', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [{ id: 'invoice-1', currency: 'ARS' }] }) };

    const invoice = await generateInvoice({
      organizationId: 'org-1',
      subscriptionId: 'subscription-1',
      amount: 1200,
      currency: 'ARS',
      client,
    });

    expect(invoice.currency).toBe('ARS');
    expect(client.query.mock.calls[0][0]).toContain('amount, currency, status');
    expect(client.query.mock.calls[0][1]).toEqual(['org-1', 'subscription-1', 1200, 'ARS', 'draft', undefined, undefined, undefined]);
  });

  it('does not invent a currency when a new invoice has none supplied', async () => {
    const client = { query: vi.fn() };

    await expect(generateInvoice({ organizationId: 'org-1', amount: 1200, client }))
      .rejects.toMatchObject({ code: 'INVOICE_CURRENCY_REQUIRED' });
    expect(client.query).not.toHaveBeenCalled();
  });

  it('rejects unsupported currency for a new invoice', async () => {
    const client = { query: vi.fn() };
    await expect(generateInvoice({ organizationId: 'org-1', amount: 1200, currency: 'ZZZ', client }))
      .rejects.toMatchObject({ code: 'INVOICE_CURRENCY_REQUIRED' });
    expect(client.query).not.toHaveBeenCalled();
  });
});
