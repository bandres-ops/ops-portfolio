import { describe, expect, it } from 'vitest';
import {
  filterOrganizations,
  formatLimit,
  planMonthlyLabel,
  sortPlans,
} from '../saasSuperAdminSelectors';

describe('saasSuperAdminSelectors', () => {
  it('filters organizations and returns newest first without mutating input', () => {
    const organizations = [
      { id: 'old', name: 'Alpha', active_plan_id: 'pro', status: 'active', created_at: '2026-01-01' },
      { id: 'new', name: 'Beta', active_plan_id: 'pro', status: 'suspended', created_at: '2026-08-01' },
    ];
    const result = filterOrganizations(organizations, 'beta', 'pro', 'suspended');

    expect(result.map(({ id }) => id)).toEqual(['new']);
    expect(organizations.map(({ id }) => id)).toEqual(['old', 'new']);
  });

  it('keeps plan labels and limit labels stable', () => {
    expect(planMonthlyLabel({ plan_code: 'enterprise' })).toBe('A medida');
    expect(planMonthlyLabel({ plan_code: 'standard', monthly_price: 0 })).toBe('Gratis');
    expect(formatLimit(-1)).toBe('Ilimitado');
    expect(formatLimit(null)).toBe('N/A');
  });

  it('sorts canonical plans before unknown plans', () => {
    const plans = [
      { name: 'Enterprise Plus' },
      { name: 'Custom' },
      { name: 'Standard' },
      { name: 'Pro' },
    ];
    expect(sortPlans(plans).map(({ name }) => name)).toEqual(['Standard', 'Pro', 'Enterprise Plus', 'Custom']);
  });
});
