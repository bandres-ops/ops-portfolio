import { describe, expect, it } from 'vitest';
const { validateRecipients } = require('../../src/services/automationRecipients');
const { listOrganizationAutomationPresets } = require('../../src/services/organizationAutomationPresets');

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
});
