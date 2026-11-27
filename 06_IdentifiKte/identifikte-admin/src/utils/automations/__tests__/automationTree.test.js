import { describe, expect, it } from 'vitest';
import {
  normalizeTree,
  makeGroup,
  makePredicate,
  replaceConditionChild,
  removeConditionChild,
  appendConditionChild,
  canAddConditionGroup,
  MAX_CONDITION_DEPTH,
} from '../automationTree';
import { flattenActions, createAutomationDraft } from '../automationDraft';
describe('pure automation normalization and editing', () => {
  it('normalizes absent and legacy trees, preserves explicit tree and input values', () => {
    const conditions = [{ field: 'event.id', operator: 'IN', value: ['a', 'b'] }];
    const original = structuredClone(conditions);
    expect(normalizeTree(null, conditions)).toEqual({
      type: 'group',
      operator: 'AND',
      children: [{ type: 'predicate', ...conditions[0] }],
    });
    expect(conditions).toEqual(original);
    const tree = { type: 'group', operator: 'OR', children: [] };
    expect(normalizeTree(tree, conditions)).toBe(tree);
    expect(normalizeTree()).toEqual(makeGroup());
  });
  it('replaces a branch without mutating its parent or siblings', () => {
    const left = { ...makePredicate(), value: 'old' },
      right = { ...makePredicate(), value: 'sibling' },
      tree = { ...makeGroup(), children: [left, right] };
    const next = replaceConditionChild(tree, 0, { ...left, value: 'new' });
    expect(next.children[0].value).toBe('new');
    expect(next.children[1]).toBe(right);
    expect(tree.children[0]).toBe(left);
    expect(left.value).toBe('old');
    expect(removeConditionChild(next, 0).children).toEqual([right]);
    expect(appendConditionChild(tree, makeGroup()).children).toHaveLength(3);
    expect(tree.children).toHaveLength(2);
  });
  it.each([0, 1, 2, 3, 4, 5, 6])('enforces group creation depth %s', (depth) => {
    expect(canAddConditionGroup(depth)).toBe(depth < MAX_CONDITION_DEPTH);
  });
  it('normalizes execution plans with stable existing identifiers and delays', () => {
    const action = { id: 'fixed-id', type: 'SEND_WEBHOOK', config: { webhookEndpointId: 'ep' } };
    const delay = { id: 'delay', type: 'DELAY', delay: { amount: 7 } };
    const rule = { executionPlan: [delay, { type: 'ACTION', action }] };
    const copy = structuredClone(rule);
    expect(flattenActions(rule)).toEqual([delay, action]);
    expect(rule).toEqual(copy);
    expect(createAutomationDraft({ name: 'A', enabled: false, actions: [action] }, [])).toMatchObject({
      name: 'A',
      enabled: false,
      steps: [action],
    });
  });
});
