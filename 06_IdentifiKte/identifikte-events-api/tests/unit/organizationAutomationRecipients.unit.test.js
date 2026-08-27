import { describe, expect, it } from 'vitest';
const { validateRecipients } = require('../../src/services/automationRecipients');
const { listOrganizationAutomationPresets } = require('../../src/services/organizationAutomationPresets');
const { listOrganizationOverlapWarnings } = require('../../src/services/automationOverlapService');

describe('organization automation recipients and presets', () => {
  it('accepts organization audiences and specific member ids', () => {
    expect(validateRecipients([
      { type: 'ORGANIZATION_OWNERS' },
      { type: 'ORGANIZATION_ADMINS' },
      { type: 'SPECIFIC_ORGANIZATION_MEMBERS', userIds: ['a', 'a', 'b'] },
    ])).toEqual([
      { type: 'ORGANIZATION_OWNERS' },
      { type: 'ORGANIZATION_ADMINS' },
      { type: 'SPECIFIC_ORGANIZATION_MEMBERS', userIds: ['a', 'b'] },
    ]);
  });

  it('rejects CR/LF in custom email values', () => {
    expect(() => validateRecipients([{ type: 'CUSTOM_EMAILS', emails: ['safe@example.com\\nBcc:evil@example.com'] }])).toThrowError(/email/i);
  });

  it('returns only registry-backed presets whose features are available', async () => {
    const presets = await listOrganizationAutomationPresets({ hasFeature: async (feature) => feature === 'LIVE_OPERATIONS' });
    expect(presets.map((preset) => preset.id)).toEqual(expect.arrayContaining(['ORG_CRITICAL_INCIDENT']));
    expect(presets.find((preset) => preset.id === 'ORG_VEHICLE_OFFLINE')).toBeUndefined();
    expect(presets.every((preset) => preset.scope === 'ORGANIZATION')).toBe(true);
  });

  it('reports a heuristic overlap without changing either rule', async () => {
    const rows = [
      { id: 'org-1', name: 'Org rule', scope: 'ORGANIZATION', event_id: null, trigger_type: 'incident.created', action_type: 'SEND_EMAIL', execution_plan: [], condition_tree: { type: 'group', children: [] }, enabled: true },
      { id: 'event-1', name: 'Event rule', scope: 'EVENT', event_id: 'event-a', trigger_type: 'incident.created', action_type: 'SEND_EMAIL', execution_plan: [], condition_tree: { type: 'group', children: [] }, enabled: true },
    ];
    const client = { query: async (sql) => ({ rows: sql.includes("scope = 'ORGANIZATION'") ? [rows[0]] : [rows[1]] }) };
    const warnings = await listOrganizationOverlapWarnings(client, { organizationId: 'org' });
    expect(warnings).toEqual([expect.objectContaining({ ruleId: 'org-1', relatedRuleId: 'event-1', level: 'WARNING' })]);
  });
});
