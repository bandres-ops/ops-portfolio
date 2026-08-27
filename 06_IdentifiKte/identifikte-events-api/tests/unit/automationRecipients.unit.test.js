import { describe, expect, it, vi } from 'vitest';

const { validateRecipients, resolveRecipients, MAX_RECIPIENT_FANOUT } = require('../../src/services/automationRecipients');
const { validateRuleDefinition } = require('../../src/services/automationValidation');

describe('advanced automation recipients', () => {
  it('validates bounded typed selectors and rejects arbitrary fields', () => {
    expect(validateRecipients([{ type: 'CUSTOM_EMAILS', emails: ['Ops@Example.com'] }])).toEqual([{ type: 'CUSTOM_EMAILS', emails: ['Ops@Example.com'] }]);
    expect(() => validateRecipients([{ type: 'CUSTOM_EMAILS', emails: ['bad'] }])).toThrow(/email/);
    expect(() => validateRecipients([{ type: 'EVENT_ADMINS', arbitrary: true }])).toThrow(/campos no permitidos/);
  });

  it('deduplicates role, staff and custom email recipients with a fanout bound', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ user_id: 'u1', email: 'ops@example.com', display_name: 'Ops' }] })
      .mockResolvedValueOnce({ rows: [{ user_id: 'u2', staff_id: 's1', email: 'ops@example.com', display_name: 'Staff' }] });
    const result = await resolveRecipients({ query }, { organizationId: 'org', eventId: 'event', selectors: [{ type: 'EVENT_ADMINS' }, { type: 'CUSTOM_EMAILS', emails: ['ops@example.com', 'other@example.com'] }] });
    expect(result.map((item) => item.email)).toEqual(['ops@example.com', 'other@example.com']);
    expect(MAX_RECIPIENT_FANOUT).toBe(100);
  });

  it('allows custom email recipients only for email actions and gates webhooks', () => {
    expect(validateRuleDefinition({ triggerType: 'incident.created', triggerConfig: {}, actions: [{ id: 'mail', type: 'SEND_EMAIL', config: { recipients: [{ type: 'CUSTOM_EMAILS', emails: ['ops@example.com'] }] } }] }).actions[0].config.recipients).toHaveLength(1);
    expect(() => validateRuleDefinition({ triggerType: 'incident.created', triggerConfig: {}, actions: [{ type: 'CREATE_INTERNAL_NOTIFICATION', config: { target: 'EVENT_ADMINS', title: 'x', message: 'y', recipients: [{ type: 'CUSTOM_EMAILS', emails: ['ops@example.com'] }] } }] })).toThrow(/no aceptan/);
    expect(validateRuleDefinition({ triggerType: 'incident.created', triggerConfig: {}, actions: [{ type: 'SEND_WEBHOOK', config: { webhookEndpointId: 'endpoint-1' } }] }).requiredFeatures).toEqual(['OUTBOUND_WEBHOOKS']);
  });
});
