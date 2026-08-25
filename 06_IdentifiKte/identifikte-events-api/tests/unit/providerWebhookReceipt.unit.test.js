import { beforeEach, describe, expect, it, vi } from 'vitest';
const db = require('../../src/config/database');

import {
  claimWebhookReceipt,
  finishWebhookReceipt,
  payloadHash,
  sanitizeError,
} from '../../src/services/providerWebhookReceiptService';

describe('provider webhook receipts', () => {
  const base = {
    provider: 'mercadopago',
    providerEventId: 'payment-1',
    providerPaymentId: 'payment-1',
    requestId: 'request-1',
    eventType: 'payment',
    body: { data: { id: 'payment-1' }, type: 'payment' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(db, 'withPublicTransaction');
  });

  it('claims a new event and hashes only the payload', async () => {
    const receipt = { id: 'receipt-1', processing_status: 'processing' };
    const client = { query: vi.fn().mockResolvedValue({ rows: [receipt] }) };
    db.withPublicTransaction.mockImplementationOnce((callback) => callback(client));

    const result = await claimWebhookReceipt(base);

    expect(result.claimed).toBe(true);
    expect(result.duplicate).toBe(false);
    expect(client.query.mock.calls[0][0]).toContain('ON CONFLICT DO NOTHING');
    expect(client.query.mock.calls[0][1][6]).toBe(payloadHash(base.body));
  });

  it('treats a repeated request or identical payload as duplicate', async () => {
    const client = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: 'receipt-1', processing_status: 'processed', updated_at: new Date() }] }),
    };
    db.withPublicTransaction.mockImplementationOnce((callback) => callback(client));

    await expect(claimWebhookReceipt(base)).resolves.toMatchObject({ claimed: false, duplicate: true });
  });

  it('serializes concurrent deliveries so only one claims the event', async () => {
    let claimed = false;
    const queryParams = [];
    db.withPublicTransaction.mockImplementation(async (callback) => {
      const client = {
        query: vi.fn(async (sql, params) => {
          queryParams.push(params);
          if (sql.includes('INSERT')) {
            if (claimed) return { rows: [] };
            claimed = true;
            return { rows: [{ id: 'receipt-1', processing_status: 'processing' }] };
          }
          return { rows: [{ id: 'receipt-1', processing_status: 'processing', updated_at: new Date() }] };
        }),
      };
      return callback(client);
    });

    const results = await Promise.all([
      claimWebhookReceipt({ ...base, domain: 'saas_billing' }),
      claimWebhookReceipt({ ...base, domain: 'saas_billing', requestId: 'request-2' }),
    ]);

    expect(results.filter((result) => result.claimed)).toHaveLength(1);
    expect(results.filter((result) => result.duplicate)).toHaveLength(1);
    expect(queryParams.flat()).toContain('saas_billing');
  });

  it('sanitizes stored errors and finalizes the receipt', async () => {
    expect(sanitizeError(new Error('line 1\nsecret-ish line 2'))).toBe('line 1 secret-ish line 2');
    const client = { query: vi.fn().mockResolvedValue({ rowCount: 1 }) };
    db.withPublicTransaction.mockImplementationOnce((callback) => callback(client));

    await finishWebhookReceipt('receipt-1', 'failed', new Error('provider failure'));

    expect(client.query.mock.calls[0][0]).toContain("processing_status = $2");
    expect(client.query.mock.calls[0][1]).toEqual(['receipt-1', 'failed', 'provider failure']);
  });

  it('reclaims a failed receipt for controlled provider re-delivery', async () => {
    const client = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{
          id: 'receipt-1', processing_status: 'failed', updated_at: new Date(), attempts: 1,
        }] })
        .mockResolvedValueOnce({ rows: [{
          id: 'receipt-1', processing_status: 'processing', attempts: 2,
        }] }),
    };
    db.withPublicTransaction.mockImplementationOnce((callback) => callback(client));

    await expect(claimWebhookReceipt(base)).resolves.toMatchObject({
      claimed: true,
      duplicate: false,
      retried: true,
      receipt: { attempts: 2, processing_status: 'processing' },
    });
    expect(client.query.mock.calls[2][0]).toContain('attempts = attempts + 1');
  });
});
