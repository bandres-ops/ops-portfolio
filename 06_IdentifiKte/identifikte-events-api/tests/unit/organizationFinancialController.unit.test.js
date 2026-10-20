import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const db = require('../../src/config/database.js');
const controller = require('../../src/controllers/organizationFinancialController.js');
const query = vi.fn();
const res = () => ({ json: vi.fn(), status: vi.fn(function status() { return this; }) });

describe('organization financial center and support cases', () => {
  beforeEach(() => { query.mockReset(); db.query = query; });

  it('labels net as an estimate and available funds as unverifiable', async () => {
    query.mockResolvedValue({ rows: [{ currency: 'ARS', approved_count: 2, gross_confirmed: '20000', platform_fee_confirmed: '1000', processor_fee_confirmed: '500', pending_verification: '0', refunded: '0', disputes: 0, availability_unknown_count: 2, release_date_reported_count: 0 }] });
    const response = res();
    await controller.getOrganizationFinancialSummary({ user: { organizationId: 'org-1' } }, response, vi.fn());
    const data = response.json.mock.calls[0][0].data;
    expect(data.currencies[0].estimatedOrganizationNet).toBe(18500);
    expect(data.currencies[0].fundsAvailable).toBeNull();
    expect(data.notes.estimatedOrganizationNet).toContain('No es saldo');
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
