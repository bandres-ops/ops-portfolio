import { describe, expect, it } from 'vitest';
import { formatDashboardRevenue, getOrganizationDashboardMetrics } from '../organizationDashboard';

describe('organization dashboard metrics', () => {
  it('uses organization-wide aggregate counts rather than the visible event page', () => {
    expect(getOrganizationDashboardMetrics({
      activeEvents: 3,
      upcoming30Days: 2,
      totalRegistrations: 47,
      confirmedRevenueByCurrency: [],
    })).toEqual({
      activeEvents: 3,
      upcoming30Days: 2,
      totalRegistrations: 47,
      revenueByCurrency: [],
    });
  });

  it('formats each actual currency separately and does not invent a dollar currency', () => {
    const metrics = getOrganizationDashboardMetrics({
      confirmedRevenueByCurrency: [
        { currency: 'ARS', amount: 12000 },
        { currency: 'USD', amount: 20 },
      ],
    });

    const formatted = formatDashboardRevenue(metrics);
    expect(formatted).toContain('ARS');
    expect(formatted).toContain('USD');
    expect(formatted).not.toContain('Moneda no informada');
  });

  it('identifies the empty revenue state without displaying a fabricated zero', () => {
    expect(formatDashboardRevenue(getOrganizationDashboardMetrics({}))).toBe('Sin cobros registrados');
  });
});
