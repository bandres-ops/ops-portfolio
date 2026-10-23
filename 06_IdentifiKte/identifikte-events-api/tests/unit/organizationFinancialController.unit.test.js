import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const db = require('../../src/config/database.js');
const controller = require('../../src/controllers/organizationFinancialController.js');
const query = vi.fn();
const res = () => ({ json: vi.fn(), status: vi.fn(function status() { return this; }) });

describe('organization financial center and support cases', () => {
  beforeEach(() => { query.mockReset(); db.query = query; });

  it('summarizes only online payments and marks available funds as unverifiable', async () => {
    query.mockResolvedValueOnce({ rows: [{ currency: 'ARS', approved_count: 2, gross_confirmed: '20000', platform_fee_confirmed: '1000', platform_fee_unknown_count: 0, platform_fee_requested: '1000', platform_fee_requested_unknown_count: 0, processor_fee_confirmed: '500', processor_fee_unknown_count: 0, pending_count: 1, refunded: '0', disputes: 0, availability_unknown_count: 2, release_date_reported_count: 0, net_received_confirmed_count: 0 }] });
    query.mockResolvedValueOnce({ rows: [] });
    const response = res();
    await controller.getOrganizationFinancialSummary({ user: { organizationId: 'org-1' }, query: { event: 'Festival' } }, response, vi.fn());
    const [sql, values] = query.mock.calls[0];
    const data = response.json.mock.calls[0][0].data;
    expect(sql).toContain("LOWER(COALESCE(r.payment_provider, '')) = ANY($2::text[])");
    expect(sql).toContain('r.provider_payment_id');
    expect(sql).toContain('r.provider_preference_id');
    expect(sql).toContain("= 'provider'");
    expect(sql).toContain('transferencia');
    expect(sql).toContain('COALESCE(r.buyer_total, r.ticket_price, 0) > 0');
    expect(sql).toContain('LOWER(e.name) LIKE $3');
    expect(values.slice(0, 3)).toEqual(['org-1', ['mercadopago'], '%festival%']);
    expect(data.currencies[0].estimatedOrganizationNet).toBe(18500);
    expect(data.currencies[0].fundsAvailable).toBeNull();
    expect(data.notes.estimatedOrganizationNet).toContain('No es saldo');
  });

  it('does not turn missing commissions into zero in online payment summaries', async () => {
    query.mockResolvedValueOnce({ rows: [{ currency: 'ARS', approved_count: 1, gross_confirmed: '10000', platform_fee_confirmed: '0', platform_fee_unknown_count: 1, platform_fee_requested: '0', platform_fee_requested_unknown_count: 1, processor_fee_confirmed: '0', processor_fee_unknown_count: 1, pending_count: 0, refunded: '0', disputes: 0, availability_unknown_count: 1, release_date_reported_count: 0, net_received_confirmed_count: 0 }] });
    query.mockResolvedValueOnce({ rows: [{ currency: 'ARS', confirmed_amount: '250', confirmed_count: 1, unknown_count: 1 }] });
    const response = res();

    await controller.getOrganizationFinancialSummary({ user: { organizationId: 'org-1' }, query: {} }, response, vi.fn());

    const item = response.json.mock.calls[0][0].data.currencies[0];
    expect(item.platformFeeConfirmed).toBeNull();
    expect(item.platformFeeRequested).toBeNull();
    expect(item.processorFeeConfirmed).toBeNull();
    expect(item.estimatedOrganizationNet).toBeNull();
  });

  it('lists provider disputes as read-only, organization-scoped records without exposing provider ids', async () => {
    query.mockResolvedValue({ rows: [{ caseType: 'claim', status: 'open', amount: '5000', currency: 'ARS', eventName: 'Festival', updatedAt: '2026-10-20T10:00:00Z' }] });
    const response = res();
    await controller.listOrganizationPaymentDisputes({ user: { organizationId: 'org-1' } }, response, vi.fn());
    const [sql, values] = query.mock.calls[0];
    expect(values).toEqual(['org-1']);
    expect(sql).toContain('WHERE d.organization_id=$1');
    expect(sql).not.toContain('provider_payment_id AS');
    expect(response.json.mock.calls[0][0].data.disputes[0]).toMatchObject({ caseType: 'claim', status: 'open', amount: '5000' });
  });

  it('rejects a support case category before writing anything', async () => {
    const next = vi.fn();
    await controller.createOrganizationCase({ user: { organizationId: 'org-1', id: 'user-1' }, body: { category: 'refund_money_now', description: 'Necesito ayuda' } }, res(), next);
    expect(query).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'INVALID_CASE_CATEGORY' }));
  });

  it('rejects payment credentials and card numbers from case descriptions', async () => {
    const next = vi.fn();
    await controller.createOrganizationCase({ user: { organizationId: 'org-1', id: 'user-1' }, body: { category: 'other', description: 'Mi tarjeta 4111 1111 1111 1111 no aparece' } }, res(), next);
    expect(query).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'SENSITIVE_CASE_CONTENT' }));
  });
});
