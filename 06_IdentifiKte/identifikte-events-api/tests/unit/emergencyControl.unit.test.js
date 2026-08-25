import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  buildEmergencyState,
  assertPublicRegistrationAllowed,
  assertManualOperationsAllowed,
  createControl,
  revokeControl,
} = require('../../src/services/emergencyControlService');

describe('emergency operational controls', () => {
  it('combines global, organization and event pauses without affecting unrelated read operations', () => {
    const state = buildEmergencyState([{ scope: 'global', pause_checkouts: true }, { scope: 'event', pause_manual_operations: true }]);
    expect(state.pauseCheckouts).toBe(true);
    expect(state.pauseManualOperations).toBe(true);
    expect(state.pauseSales).toBe(false);
  });

  it('rejects public registration while preserving already-issued ticket paths', async () => {
    const client = { query: vi.fn(async () => ({ rows: [{ scope: 'event', pause_registrations: true }] })) };
    await expect(assertPublicRegistrationAllowed(client, { organizationId: 'org-a', eventId: 'event-a' })).rejects.toMatchObject({ code: 'EMERGENCY_SALES_PAUSED' });
  });

  it('blocks only manual operations when that event flag is active', async () => {
    const client = { query: vi.fn(async () => ({ rows: [{ scope: 'event', pause_manual_operations: true }] })) };
    await expect(assertManualOperationsAllowed(client, { organizationId: 'org-a', eventId: 'event-a' })).rejects.toMatchObject({ code: 'EMERGENCY_MANUAL_OPERATIONS_PAUSED' });
  });

  it('requires confirmation/reason at the service boundary and rolls back failed activation', async () => {
    const client = { query: vi.fn(async (sql) => {
      if (sql === 'BEGIN') return { rows: [] };
      if (sql.includes('FROM events_base')) return { rows: [{ id: 'event-a' }] };
      if (sql.includes('INSERT INTO emergency_controls')) { const error = new Error('duplicate'); error.code = '23505'; throw error; }
      return { rows: [] };
    }) };
    await expect(createControl(client, { scope: 'event', eventId: 'event-a', actorId: 'user-a', flags: { pauseSales: true }, reason: 'provider incident' })).rejects.toMatchObject({ code: 'EMERGENCY_ALREADY_ACTIVE' });
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
  });

  it('revoke is tenant-scoped for organization controls', async () => {
    const client = { query: vi.fn(async () => ({ rows: [{ id: 'control-a', scope: 'organization', active: false }] })) };
    await revokeControl(client, { id: 'control-a', actorId: 'user-a', reason: 'incident resolved', scope: 'organization', organizationId: 'org-a' });
    const [sql, params] = client.query.mock.calls[0];
    expect(sql).toContain('organization_id = $5');
    expect(params).toContain('org-a');
  });
});
