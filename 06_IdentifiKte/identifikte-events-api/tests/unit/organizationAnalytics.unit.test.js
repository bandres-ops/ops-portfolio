import { describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { getOrganizationAdvancedAnalytics } = require('../../src/services/organizationAnalyticsService');

describe('organization advanced analytics', () => {
  it('aggregates event, trend and source datasets without loading individual records', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{
        event_id: 'event-a', event_name: 'Evento A', event_status: 'finished',
        currency: 'ARS',
        entries_issued: '10', paid_entries: '8', provider_entries: '6', manual_entries: '1',
        complimentary_entries: '1', pending_payment: '2', check_ins: '5', revenue: '8000', average_ticket: '1000',
      }] })
      .mockResolvedValueOnce({ rows: [{ month: '2026-08-01T00:00:00.000Z', currency: 'ARS', paid_entries: '8', check_ins: '5', revenue: '8000' }] })
      .mockResolvedValueOnce({ rows: [{ source: 'provider', currency: 'ARS', entries: '6', revenue: '6000' }, { source: 'complimentary', currency: 'ARS', entries: '1', revenue: '0' }] });

    const result = await getOrganizationAdvancedAnalytics('org-a', { query });

    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls.every((call) => call[1])).toBe(true);
    expect(query.mock.calls.every((call) => call[1][0] === 'org-a')).toBe(true);
    expect(result.summary).toMatchObject({ eventCount: 1, entriesIssued: 10, paidEntries: 8, checkIns: 5, revenue: 8000 });
    expect(result.summary.attendanceRate).toBe(0.5);
    expect(result.events[0].attendanceRate).toBe(0.5);
    expect(result.sources).toHaveLength(2);
    expect(query.mock.calls[0][0]).toContain('r.organization_id = e.organization_id');
    expect(query.mock.calls[1][0]).toContain('r.organization_id = e.organization_id');
    expect(query.mock.calls[2][0]).toContain('r.organization_id = e.organization_id');
    expect(query.mock.calls[0][0]).toContain("r.payment_status IN ('paid', 'manual_approved')");
    expect(query.mock.calls[0][0]).toContain('r.checked_in = TRUE');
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
      currency: null,
      mixedCurrencies: false,
      totalsByCurrency: [],
      attendanceRate: null,
      averageTicket: 0,
    });
    expect(result.events).toEqual([]);
    expect(result.trends).toEqual([]);
    expect(result.sources).toEqual([]);
  });

  it('keeps valid zero-valued metrics for events without payments', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{
        event_id: 'event-free', event_name: 'Evento gratuito', event_status: 'active',
        currency: 'ARS',
        entries_issued: '3', paid_entries: '0', provider_entries: '0', manual_entries: '0',
        complimentary_entries: '3', pending_payment: '0', check_ins: '2', revenue: '0', average_ticket: '0',
      }, {
        event_id: 'event-empty', event_name: 'Sin pagos', event_status: 'active',
        currency: 'ARS',
        entries_issued: '0', paid_entries: '0', provider_entries: '0', manual_entries: '0',
        complimentary_entries: '0', pending_payment: '0', check_ins: '0', revenue: '0', average_ticket: '0',
      }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await getOrganizationAdvancedAnalytics('org-a', { query });

    expect(result.summary.revenue).toBe(0);
    expect(result.events[0].attendanceRate).toBe(2 / 3);
    expect(result.events[1].attendanceRate).toBeNull();
    expect(Number.isFinite(result.summary.averageTicket)).toBe(true);
  });

  it('preserves currency buckets and omits flat amounts when an event has mixed currencies', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [
        { event_id: 'event-mixed', event_name: 'Evento mixto', event_status: 'active', currency: 'ARS', entries_issued: '1', paid_entries: '1', provider_entries: '1', manual_entries: '0', complimentary_entries: '0', pending_payment: '0', check_ins: '0', revenue: '100', average_ticket: '100' },
        { event_id: 'event-mixed', event_name: 'Evento mixto', event_status: 'active', currency: 'USD', entries_issued: '1', paid_entries: '1', provider_entries: '1', manual_entries: '0', complimentary_entries: '0', pending_payment: '0', check_ins: '0', revenue: '20', average_ticket: '20' },
      ] })
      .mockResolvedValueOnce({ rows: [
        { month: '2026-09-01', currency: 'ARS', paid_entries: '1', check_ins: '0', revenue: '100' },
        { month: '2026-09-01', currency: 'USD', paid_entries: '1', check_ins: '0', revenue: '20' },
      ] })
      .mockResolvedValueOnce({ rows: [
        { source: 'provider', currency: 'ARS', entries: '1', revenue: '100' },
        { source: 'provider', currency: 'USD', entries: '1', revenue: '20' },
      ] });

    const result = await getOrganizationAdvancedAnalytics('org-a', { query });

    expect(result.summary).toMatchObject({ revenue: null, currency: null, mixedCurrencies: true, totalsByCurrency: [{ currency: 'ARS', revenue: 100 }, { currency: 'USD', revenue: 20 }] });
    expect(result.events[0]).toMatchObject({ revenue: null, averageTicket: null, mixedCurrencies: true, totalsByCurrency: [{ currency: 'ARS', revenue: 100, averageTicket: 100 }, { currency: 'USD', revenue: 20, averageTicket: 20 }] });
    expect(result.trends.map(({ month, currency, revenue }) => ({ month, currency, revenue }))).toEqual([
      { month: '2026-09-01', currency: 'ARS', revenue: 100 },
      { month: '2026-09-01', currency: 'USD', revenue: 20 },
    ]);
    expect(result.sources.map(({ currency, revenue }) => ({ currency, revenue }))).toEqual([{ currency: 'ARS', revenue: 100 }, { currency: 'USD', revenue: 20 }]);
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
