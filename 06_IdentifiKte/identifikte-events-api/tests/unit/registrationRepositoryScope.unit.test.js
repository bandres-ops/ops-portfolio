import { afterEach, describe, expect, it, vi } from 'vitest';

const repository = require('../../src/repositories/RegistrationRepository');

describe('registration listing and summary scope', () => {
  afterEach(() => vi.restoreAllMocks());

  it('excludes soft-deleted registrations from list totals and rows', async () => {
    const query = vi.spyOn(repository, 'query')
      .mockResolvedValueOnce({ rows: [{ count: '4' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'registration-1' }] });

    const result = await repository.findRegistrationsWithFilters('event-a', { status: 'incident' }, { safeLimit: 50, offset: 0 });

    expect(query.mock.calls[0][0]).toContain('r.deleted_at IS NULL');
    expect(query.mock.calls[1][0]).toContain('r.deleted_at IS NULL');
    expect(query.mock.calls[0][0]).toContain("r.payment_status IN ('failed', 'refunded', 'cancelled', 'canceled', 'chargeback', 'charged_back')");
    expect(result.total).toBe(4);
  });

  it('uses only paid registrations as the accreditation and pending-check-in denominator', async () => {
    const query = vi.spyOn(repository, 'query').mockResolvedValue({ rows: [{ total: 4, paid: 2, checked_in: 1, pending_checkin: 1 }] });

    await repository.getEventRegistrationStats('event-a');

    const sql = query.mock.calls[0][0];
    expect(sql).toContain('WHERE event_id = $1 AND deleted_at IS NULL');
    expect(sql).toMatch(/FILTER\s*\(WHERE\s+r\.payment_status IN \('paid', 'manual_approved'\) AND checked_in = true\)/);
    expect(sql).toMatch(/FILTER\s*\(WHERE\s+r\.payment_status IN \('paid', 'manual_approved'\) AND checked_in = false\)/);
  });
});
