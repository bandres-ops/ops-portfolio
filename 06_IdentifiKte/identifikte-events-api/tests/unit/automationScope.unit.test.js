import { describe, expect, it, vi } from 'vitest';

const { toRule, listRules } = require('../../src/services/automationService');
const { validateRuleDefinition } = require('../../src/services/automationValidation');

describe('organization-scoped automations', () => {
  it('serializes scope and keeps source event fields separate', () => {
    expect(toRule({ id: 'r1', organization_id: 'o1', event_id: null, scope: 'ORGANIZATION', name: 'Org', trigger_type: 'incident.created', trigger_config: {}, action_type: 'SEND_EMAIL', action_config: {}, enabled: true }).scope).toBe('ORGANIZATION');
    expect(toRule({ id: 'r2', organization_id: 'o1', event_id: 'e1', name: 'Event', trigger_type: 'incident.created', trigger_config: {}, action_type: 'SEND_EMAIL', action_config: {}, enabled: true }).scope).toBe('EVENT');
  });

  it('validates event filters for an organization rule through the shared condition engine', () => {
    const result = validateRuleDefinition({ triggerType: 'incident.created', triggerConfig: {}, actions: [{ type: 'SEND_EMAIL', config: {} }], conditionTree: { type: 'group', operator: 'AND', children: [{ type: 'predicate', field: 'event.id', operator: 'IN', value: ['event-a', 'event-b'] }] } });
    expect(result.conditionTree.children[0].field).toBe('event.id');
  });

  it('lists organization rules without requiring an event id', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [] }) };
    await listRules({ organizationId: 'org-1', scope: 'ORGANIZATION', client });
    expect(client.query.mock.calls[0][0]).toContain("scope = $2");
    expect(client.query.mock.calls[0][0]).toContain('event_id IS NULL');
  });
});
