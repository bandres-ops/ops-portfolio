import { describe, expect, it } from 'vitest';

const {
  MAX_CONDITION_DEPTH,
  MAX_PREDICATES,
  conditionsMatch,
  evaluateConditionTree,
  hasAdvancedTree,
  listConditionCapabilities,
  normalizeConditionTree,
} = require('../../src/services/automationConditions');

const predicate = (field, operator, value) => ({ type: 'predicate', field, operator, value });

describe('advanced automation condition tree', () => {
  it('keeps legacy lists as an implicit AND group', () => {
    const normalized = normalizeConditionTree([
      { field: 'incident.severity', operator: 'EQ', value: 'CRITICAL' },
      { field: 'incident.type', operator: 'EQ', value: 'MEDICAL' },
    ], 'incident.created');
    expect(normalized.tree.operator).toBe('AND');
    expect(normalized.advanced).toBe(false);
    expect(conditionsMatch(normalized.tree, {
      triggerType: 'incident.created', severity: 'CRITICAL', incidentType: 'MEDICAL',
    })).toBe(true);
  });

  it('evaluates nested AND/OR groups deterministically', () => {
    const tree = {
      type: 'group', operator: 'AND', children: [
        predicate('incident.severity', 'EQ', 'CRITICAL'),
        { type: 'group', operator: 'OR', children: [
          predicate('incident.type', 'EQ', 'MEDICAL'),
          predicate('incident.type', 'EQ', 'SECURITY'),
        ] },
      ],
    };
    expect(hasAdvancedTree(tree)).toBe(true);
    expect(evaluateConditionTree(tree, {
      triggerType: 'incident.created', severity: 'CRITICAL', incidentType: 'SECURITY',
    }).matched).toBe(true);
    expect(evaluateConditionTree(tree, {
      triggerType: 'incident.created', severity: 'HIGH', incidentType: 'SECURITY',
    }).matched).toBe(false);
  });

  it('enforces typed fields, depth and predicate limits', () => {
    expect(() => normalizeConditionTree({ type: 'group', operator: 'AND', children: [
      predicate('route.progress', 'GTE', '50'),
    ] }, 'route.progress_reached')).toThrow('numérico');
    expect(() => normalizeConditionTree({ type: 'group', operator: 'AND', children: [
      predicate('incident.severity', 'EQ', 'CRITICAL'),
    ], extra: true }, 'incident.created')).toThrow();
    const tooMany = Array.from({ length: MAX_CONDITION_DEPTH + 1 }, () => ({ type: 'group', operator: 'AND', children: [] }));
    let nested = predicate('incident.severity', 'EQ', 'CRITICAL');
    for (let index = tooMany.length - 1; index >= 0; index -= 1) nested = { ...tooMany[index], children: [nested] };
    expect(() => normalizeConditionTree(nested, 'incident.created')).toThrow(/profundidad/);
    expect(() => normalizeConditionTree({ type: 'group', operator: 'AND', children: Array.from({ length: MAX_PREDICATES + 1 }, () => predicate('incident.severity', 'EQ', 'CRITICAL')) }, 'incident.created')).toThrow(/predicados/);
  });

  it('returns only safe, trigger-compatible capabilities', () => {
    const capabilities = listConditionCapabilities('incident.created');
    expect(capabilities.some((field) => field.id === 'incident.severity')).toBe(true);
    expect(capabilities.some((field) => field.id === 'payment.amount')).toBe(false);
    expect(capabilities.every((field) => !('sourcePath' in field))).toBe(true);
  });
});
