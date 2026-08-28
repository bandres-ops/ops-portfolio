import { describe, expect, it } from 'vitest';

const registry = require('../../src/services/outboundWebhookRegistry');

describe('outbound webhook registry', () => {
  it('exposes only canonical operational events', () => {
    expect(registry.listWebhookEventTypes().map((entry) => entry.type)).toEqual([
      'incident.created', 'incident.resolved', 'checkpoint.reached', 'vehicle.offline', 'ticket.transferred',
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

  it('serializes a safe completed ticket transfer envelope', () => {
    const payload = registry.serializeOperationalEvent({
      id: 'event-transfer', organization_id: 'org-1', event_id: 'event-domain', type: 'TICKET_TRANSFERRED',
      source_entity_id: 'registration-1', occurred_at: '2026-01-01T00:00:00Z',
      metadata: { transferId: 'transfer-1', fromHolder: 'a***@example.com', toHolder: 'b***@example.com', token: 'must-not-leak' },
    });
    expect(payload.type).toBe('ticket.transferred');
    expect(payload.data).toMatchObject({ registration_id: 'registration-1', transfer_id: 'transfer-1' });
    expect(JSON.stringify(payload)).not.toContain('must-not-leak');
  });
});
