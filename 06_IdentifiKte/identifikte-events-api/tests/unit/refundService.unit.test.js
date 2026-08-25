import { describe, expect, it, vi, afterEach } from 'vitest';
const db = require('../../src/config/database');
import {
  REFUND_STATUSES,
  getRefundRequest,
  isAmbiguousRefundError,
  reserveRefund,
} from '../../src/services/refundService';

describe('refund orchestration', () => {
  afterEach(() => vi.restoreAllMocks());

  it('recognizes only a durable refund request object', () => {
    expect(getRefundRequest({ refund_request: { status: 'pending' } })).toEqual({ status: 'pending' });
    expect(getRefundRequest({ refund_request: 'pending' })).toBeNull();
    expect(getRefundRequest(null)).toBeNull();
  });

  it('classifies timeouts and provider 5xx reconciliation errors as ambiguous', () => {
    expect(isAmbiguousRefundError({ code: 'MERCADOPAGO_TIMEOUT' })).toBe(true);
    expect(isAmbiguousRefundError({ code: 'MERCADOPAGO_REFUND_RECONCILIATION_REQUIRED' })).toBe(true);
    expect(isAmbiguousRefundError({ code: 'MERCADOPAGO_REFUND_ERROR' })).toBe(false);
  });

  it('commits the pending marker before the provider call can be made', async () => {
    const queries = [];
    const client = {
      query: vi.fn(async (sql, params) => {
        queries.push([sql, params]);
        if (sql.includes('SELECT r.*, e.organization_id')) {
          return { rows: [{
            id: 'registration-1',
            event_id: 'event-1',
            organization_id: 'org-1',
            event_organization_id: 'org-1',
            payment_status: 'paid',
            checked_in: false,
            payment_provider: 'mercadopago',
            provider_payment_id: 'payment-1',
            buyer_total: 100,
            ticket_price: 100,
            currency: 'ARS',
            additional_data: {},
            mp_access_token: 'tenant-token',
          }] };
        }
        return { rows: [{ id: 'registration-1', additional_data: {} }] };
      }),
    };
    vi.spyOn(db, 'withTransaction').mockImplementation(async (callback) => callback(client));

    const result = await reserveRefund({
      eventId: 'event-1',
      registrationId: 'registration-1',
      actorId: 'admin-1',
      reason: 'duplicate purchase',
    });

    expect(result.status).toBe(REFUND_STATUSES.PENDING);
    expect(result.refundRequest.idempotency_key).toBe('registration:registration-1:full-refund');
    expect(queries.some(([sql]) => sql.includes("'{refund_request}'"))).toBe(true);
  });

  it('does not reserve or call again while a refund is pending', async () => {
    const client = {
      query: vi.fn(async (sql) => {
        if (sql.includes('SELECT r.*, e.organization_id')) {
          return { rows: [{
            id: 'registration-1',
            event_id: 'event-1',
            payment_status: 'paid',
            additional_data: {
              refund_request: {
                request_id: 'request-1',
                idempotency_key: 'registration:registration-1:full-refund',
                status: REFUND_STATUSES.PENDING,
              },
            },
          }] };
        }
        throw new Error('pending request must not be updated');
      }),
    };
    vi.spyOn(db, 'withTransaction').mockImplementation(async (callback) => callback(client));

    const result = await reserveRefund({ eventId: 'event-1', registrationId: 'registration-1' });

    expect(result.pending).toBe(true);
    expect(result.refundRequest.request_id).toBe('request-1');
    expect(client.query).toHaveBeenCalledTimes(1);
  });
});
