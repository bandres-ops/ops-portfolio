import { describe, expect, it } from 'vitest';

const { FIELDS, conditionsMatch, validateConditions, SEVERITY_RANK } = require('../../src/services/automationConditions');

describe('Automations V2 conditions', () => {
  it('exposes only trigger-compatible fields and explicit operators', () => {
    expect(FIELDS['vehicle.id'].triggers).toContain('vehicle.route_deviation');
    expect(() => validateConditions([{ field: 'vehicle.id', operator: 'GTE', value: 'x' }], 'vehicle.route_deviation')).toThrow(/operador/);
    expect(() => validateConditions([{ field: 'vehicle.id', operator: 'EQ', value: 'x' }], 'incident.created')).toThrow(/disponible/);
  });

  it('evaluates deterministic AND conditions by canonical IDs and severity rank', () => {
    const conditions = validateConditions([
      { field: 'incident.severity', operator: 'GTE', value: 'HIGH' },
    ], 'incident.created');
    expect(SEVERITY_RANK.CRITICAL).toBeGreaterThan(SEVERITY_RANK.HIGH);
    expect(conditionsMatch(conditions, { severity: 'CRITICAL' })).toBe(true);
    expect(conditionsMatch(conditions, { severity: 'MEDIUM' })).toBe(false);
  });

  it('returns no match for missing trigger-time fields', () => {
    const conditions = validateConditions([{ field: 'staff.role', operator: 'EQ', value: 'coordinator' }], 'staff.gps_lost');
    expect(conditionsMatch(conditions, { staffId: 'staff-1' })).toBe(false);
  });

  it('evaluates canonical capacity facts for organization-scoped rules', () => {
    const conditions = validateConditions([
      { field: 'capacity.percentage', operator: 'GTE', value: 90 },
    ], 'CAPACITY_THRESHOLD_REACHED');
    expect(conditionsMatch(conditions, { currentUsage: 90 })).toBe(true);
    expect(conditionsMatch(conditions, { currentUsage: 89 })).toBe(false);
  });
});
