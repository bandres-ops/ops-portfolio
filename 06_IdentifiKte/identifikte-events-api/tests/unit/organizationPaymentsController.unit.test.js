import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const db = require('../../src/config/database.js');
const { listOrganizationPayments } = require('../../src/controllers/organizationPaymentsController.js');
const query = vi.fn();

const response = () => ({ json: vi.fn() });

describe('organization payments center', () => {
  beforeEach(() => {
    query.mockReset();
    db.query = query;
  });

  it('limits payment rows to the authenticated organization and marks unknown availability as unknown', async () => {
    query.mockResolvedValue({ rows: [{ registration_id: 'reg-1', event_name: 'Event', payment_status: 'paid', payment_provider: 'mercadopago', provider_payment_id: 'mp-1', buyer_total: 10, money_release_date: null, processor_fee: null, total_count: 1 }] });
    const res = response();
    const next = vi.fn();
    await listOrganizationPayments({ user: { organizationId: 'org-A' }, query: {} }, res, next);

    expect(query.mock.calls[0][0]).toContain('r.organization_id = $1');
    expect(query.mock.calls[0][1][0]).toBe('org-A');
    expect(res.json.mock.calls[0][0].data.payments[0].availabilityStatus).toBe('unknown');
    expect(res.json.mock.calls[0][0].data.payments[0].confirmedProcessorFee).toBeNull();
    expect(next).not.toHaveBeenCalled();
  });

  it('includes only configured online providers with a provider reference and a paid amount', async () => {
    query.mockResolvedValue({ rows: [] });
    const res = response();
    const next = vi.fn();

    await listOrganizationPayments({ user: { organizationId: 'org-A' }, query: {} }, res, next);

    const [sql, values] = query.mock.calls[0];
    expect(sql).toContain("LOWER(COALESCE(r.payment_provider, '')) = ANY($2::text[])");
    expect(sql).toContain('r.provider_payment_id');
    expect(sql).toContain('r.provider_preference_id');
    expect(sql).toContain("= 'provider'");
    expect(sql).toContain('transferencia');
    expect(sql).toContain('COALESCE(r.buyer_total, r.ticket_price, 0) > 0');
    expect(values.slice(0, 2)).toEqual(['org-A', ['mercadopago']]);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns tenant-scoped refund reconciliation fields for each online payment', async () => {
    query.mockResolvedValue({ rows: [{ registration_id: 'reg-refund', payment_status: 'paid', confirmed_refund_amount: '25.00', refund_unknown_count: 1, total_count: 1 }] });
    const res = response();
    await listOrganizationPayments({ user: { organizationId: 'org-A' }, query: {} }, res, vi.fn());

    const sql = query.mock.calls[0][0];
    const payment = res.json.mock.calls[0][0].data.payments[0];
    expect(sql).toContain('FROM payment_provider_refunds pr');
    expect(sql).toContain('pr.registration_id=r.id AND pr.organization_id=r.organization_id');
    expect(payment).toMatchObject({ confirmed_refund_amount: '25.00', refund_unknown_count: 1 });
  });

  it('applies the same search and status filters to paginated provider results', async () => {
    query.mockResolvedValue({ rows: [] });
    const res = response();
    const next = vi.fn();

    await listOrganizationPayments({ user: { organizationId: 'org-A' }, query: { event: 'Concierto', ticketType: 'VIP', status: 'pending' } }, res, next);

    const [sql, values] = query.mock.calls[0];
    expect(sql).toContain('LOWER(e.name) LIKE $3');
    expect(sql).toContain('LOWER(r.payment_status) = ANY($4::text[])');
    expect(values).toEqual(['org-A', ['mercadopago'], '%concierto%', ['pending'], '%vip%', 25, 0]);
    expect(next).not.toHaveBeenCalled();
  });

  it('includes approved provider payments in the paid filter', async () => {
    query.mockResolvedValue({ rows: [] });
    const res = response();
    const next = vi.fn();

    await listOrganizationPayments({ user: { organizationId: 'org-A' }, query: { status: 'paid' } }, res, next);

    expect(query.mock.calls[0][1]).toEqual(['org-A', ['mercadopago'], ['paid', 'approved'], 25, 0]);
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects invalid date filters before querying', async () => {
    const res = response();
    const next = vi.fn();
    await listOrganizationPayments({ user: { organizationId: 'org-A' }, query: { from: 'not-a-date' } }, res, next);
    expect(query).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'INVALID_PAYMENT_FILTER' }));
  });

  it('returns saved payments without reconciliation metadata when optional reconciliation tables are not installed', async () => {
    query
      .mockRejectedValueOnce(Object.assign(new Error('relation "payment_reconciliation_state" does not exist'), { code: '42P01' }))
      .mockResolvedValueOnce({ rows: [{ registration_id: 'reg-legacy', event_name: 'Event', payment_status: 'paid', total_count: 1 }] });
    const res = response();
    const next = vi.fn();

    await listOrganizationPayments({ user: { organizationId: 'org-A' }, query: {} }, res, next);

    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[1][0]).not.toContain('payment_reconciliation_state');
    expect(res.json.mock.calls[0][0].data.reconciliationAvailable).toBe(false);
    expect(res.json.mock.calls[0][0].data.payments[0].financialVerification).toBe('not_checked');
    expect(next).not.toHaveBeenCalled();
  });

  it('falls back safely when the optional refund reconciliation table is not installed', async () => {
    query
      .mockRejectedValueOnce(Object.assign(new Error('relation "payment_provider_refunds" does not exist'), { code: '42P01' }))
      .mockResolvedValueOnce({ rows: [{ registration_id: 'reg-legacy', payment_status: 'paid', total_count: 1 }] });
    const res = response();
    const next = vi.fn();
    await listOrganizationPayments({ user: { organizationId: 'org-A' }, query: {} }, res, next);

    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[1][0]).not.toContain('payment_provider_refunds');
    expect(res.json.mock.calls[0][0].data.payments[0].refund_unknown_count).toBeNull();
    expect(next).not.toHaveBeenCalled();
  });

  it('does not retry unrelated database errors', async () => {
    query.mockRejectedValueOnce(Object.assign(new Error('unexpected database failure'), { code: 'XX000' }));
    const res = response();
    const next = vi.fn();

    await listOrganizationPayments({ user: { organizationId: 'org-A' }, query: {} }, res, next);

    expect(query).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'XX000' }));
  });
});
