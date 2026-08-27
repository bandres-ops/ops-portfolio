import { describe, expect, it } from 'vitest';

const registry = require('../../src/services/outboundWebhookRegistry');

describe('outbound webhook registry', () => {
  it('exposes only canonical operational events', () => {
    expect(registry.listWebhookEventTypes().map((entry) => entry.type)).toEqual([
      'incident.created', 'incident.resolved', 'checkpoint.reached', 'vehicle.offline',
    ]);
  });

  it('rejects arbitrary event types', () => {
    expect(() => registry.assertSupportedEventTypes(['database.error'])).toThrowError(/no está disponible/);
  });

  it('serializes a safe incident envelope without raw metadata', () => {
    const payload = registry.serializeOperationalEvent({
      id: 'event-1', organization_id: 'org-1', event_id: 'event-domain', type: 'INCIDENT_CREATED',
      source_entity_id: 'incident-1', occurred_at: '2026-01-01T00:00:00Z',
      metadata: { status: 'OPEN', severity: 'CRITICAL', evidenceUrl: 'secret' },
    });
    expect(payload.type).toBe('incident.created');
    expect(payload.version).toBe('1');
    expect(payload.data).not.toHaveProperty('evidenceUrl');
    expect(payload).not.toHaveProperty('secret');
  });
});
