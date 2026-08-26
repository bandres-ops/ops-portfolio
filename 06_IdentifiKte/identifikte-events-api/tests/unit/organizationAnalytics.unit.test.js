import { describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { getOrganizationAdvancedAnalytics } = require('../../src/services/organizationAnalyticsService');

describe('organization advanced analytics', () => {
  it('aggregates event, trend and source datasets without loading individual records', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{
        event_id: 'event-a', event_name: 'Evento A', event_status: 'finished',
        entries_issued: '10', paid_entries: '8', provider_entries: '6', manual_entries: '1',
        complimentary_entries: '1', pending_payment: '2', check_ins: '5', revenue: '8000', average_ticket: '1000',
      }] })
      .mockResolvedValueOnce({ rows: [{ month: '2026-08-01T00:00:00.000Z', paid_entries: '8', check_ins: '5', revenue: '8000' }] })
      .mockResolvedValueOnce({ rows: [{ source: 'provider', entries: '6', revenue: '6000' }, { source: 'complimentary', entries: '1', revenue: '0' }] });

    const result = await getOrganizationAdvancedAnalytics('org-a', { query });

    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls.every((call) => call[1])).toBe(true);
    expect(query.mock.calls.every((call) => call[1][0] === 'org-a')).toBe(true);
    expect(result.summary).toMatchObject({ eventCount: 1, entriesIssued: 10, paidEntries: 8, checkIns: 5, revenue: 8000 });
    expect(result.summary.attendanceRate).toBe(0.5);
    expect(result.events[0].attendanceRate).toBe(0.5);
    expect(result.sources).toHaveLength(2);
  });

  it('returns empty aggregates for an organization without events', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await getOrganizationAdvancedAnalytics('org-empty', { query });

    expect(result.summary).toEqual({
      eventCount: 0,
      entriesIssued: 0,
      paidEntries: 0,
      pendingPayment: 0,
      checkIns: 0,
      revenue: 0,
      attendanceRate: null,
      averageTicket: 0,
    });
    expect(result.events).toEqual([]);
    expect(result.trends).toEqual([]);
    expect(result.sources).toEqual([]);
  });

  it('establishes an explicit tenant transaction when no client is supplied', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const withTenantTransaction = vi.spyOn(db, 'withTenantTransaction')
      .mockImplementation(async (organizationId, callback) => callback({ query }));

    await getOrganizationAdvancedAnalytics('org-explicit-context');

    expect(withTenantTransaction).toHaveBeenCalledWith('org-explicit-context', expect.any(Function));
    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls.every((call) => call[1][0] === 'org-explicit-context')).toBe(true);

    withTenantTransaction.mockRestore();
  });
});
