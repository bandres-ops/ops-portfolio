import { describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { observeCapacityThresholds } = require('../../src/services/automationTriggerService');
const { executeCapacityAlert } = require('../../src/services/automationActionExecutor');

describe('capacity automations', () => {
  it('creates one execution when percentage crosses the threshold', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'event-1', organization_id: 'org-1', status: 'active', capacity: 100, occupied_spots: 90 }] })
      .mockResolvedValueOnce({ rows: [{ base_limits: { allows_automations: true } }] })
      .mockResolvedValueOnce({ rows: [{ id: 'rule-1', trigger_type: 'CAPACITY_THRESHOLD_REACHED', trigger_config: { percentage: 90 } }] })
      .mockResolvedValueOnce({ rows: [{ last_usage: 89, last_remaining: 11 }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'execution-1' }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));

    const result = await observeCapacityThresholds({ organizationId: 'org-1', eventId: 'event-1' });

    expect(result).toHaveLength(1);
    expect(query.mock.calls[5][0]).toContain('ON CONFLICT (automation_rule_id, idempotency_key) DO NOTHING');
    expect(query.mock.calls[5][1][4]).toBe('rule-1:event:event-1:capacity:90');
  });

  it('initializes a baseline without retroactive execution', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'event-1', organization_id: 'org-1', status: 'active', capacity: 100, occupied_spots: 95 }] })
      .mockResolvedValueOnce({ rows: [{ base_limits: { allows_automations: true } }] })
      .mockResolvedValueOnce({ rows: [{ id: 'rule-1', trigger_type: 'CAPACITY_THRESHOLD_REACHED', trigger_config: { percentage: 90 } }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));

    const result = await observeCapacityThresholds({ organizationId: 'org-1', eventId: 'event-1' });

    expect(result).toEqual([]);
    expect(query.mock.calls[4][0]).toContain('INSERT INTO automation_capacity_rule_state');
  });

  it('creates a durable internal alert idempotently', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'event-1', name: 'Evento', status: 'active', capacity: 100, occupied_spots: 90 }] })
      .mockResolvedValueOnce({ rows: [{ id: 'alert-1' }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));

    const result = await executeCapacityAlert({
      id: 'execution-1', organization_id: 'org-1', event_id: 'event-1', action_type: 'NOTIFY_ADMINS',
      trigger_type: 'CAPACITY_THRESHOLD_REACHED', trigger_reference: JSON.stringify({ kind: 'capacity', threshold: 90, currentUsage: 90, currentRemaining: 10 }),
    });

    expect(result).toMatchObject({ status: 'queued', alertCreated: true, audience: 'admins' });
    expect(query.mock.calls[1][0]).toContain('ON CONFLICT (organization_id, idempotency_key) DO NOTHING');
  });
});
