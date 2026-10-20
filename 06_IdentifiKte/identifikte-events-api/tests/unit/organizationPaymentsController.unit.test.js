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
    query.mockResolvedValue({ rows: [{ registration_id: 'reg-1', event_name: 'Event', payment_status: 'paid', money_release_date: null, processor_fee: null, total_count: 1 }] });
    const res = response();
    const next = vi.fn();
    await listOrganizationPayments({ user: { organizationId: 'org-A' }, query: {} }, res, next);

    expect(query.mock.calls[0][0]).toContain('r.organization_id = $1');
    expect(query.mock.calls[0][1][0]).toBe('org-A');
    expect(res.json.mock.calls[0][0].data.payments[0].availabilityStatus).toBe('unknown');
    expect(res.json.mock.calls[0][0].data.payments[0].confirmedProcessorFee).toBeNull();
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects invalid date filters before querying', async () => {
    const res = response();
    const next = vi.fn();
    await listOrganizationPayments({ user: { organizationId: 'org-A' }, query: { from: 'not-a-date' } }, res, next);
    expect(query).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'INVALID_PAYMENT_FILTER' }));
  });
});
