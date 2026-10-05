import { describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { TRIGGERS, ACTIONS, STATUS } = require('../../src/services/automationRegistry');
const { executeOperationalAlert } = require('../../src/services/automationActionExecutor');
const { recordValidStaffLocation, recordCheckpointTransition, shouldBeInsideCheckpoint } = require('../../src/services/operationalAutomationService');

describe('operations automations', () => {
  it('activates operational triggers and internal alert actions', () => {
    expect(TRIGGERS.CHECKPOINT_REACHED.status).toBe(STATUS.ACTIVE);
    expect(TRIGGERS.STAFF_GPS_LOST.status).toBe(STATUS.ACTIVE);
    expect(TRIGGERS.STAFF_GPS_LOST.configSchema.allowedValues.minutes_without_signal).toEqual([5, 10, 15]);
    expect(ACTIONS.CREATE_INTERNAL_ALERT.status).toBe(STATUS.ACTIVE);
    expect(ACTIONS.NOTIFY_ADMINS.status).toBe(STATUS.ACTIVE);
  });

  it('exposes vehicle destination as a canonical automation trigger', async () => {
    const { OPERATIONAL_TRIGGER_MAP, safeTriggerReference } = require('../../src/services/operationalAutomationDispatchService');
    expect(TRIGGERS.VEHICLE_DESTINATION_REACHED).toMatchObject({ code: 'vehicle.destination_reached', status: STATUS.ACTIVE });
    expect(OPERATIONAL_TRIGGER_MAP.VEHICLE_DESTINATION_REACHED).toEqual(['vehicle.destination_reached']);
    expect(JSON.parse(safeTriggerReference({
      id: 'event-1', organization_id: 'org-1', event_id: 'event-1', type: 'VEHICLE_DESTINATION_REACHED', source_entity_id: 'vehicle-1', occurred_at: new Date().toISOString(), metadata: { routeId: 'route-1', checkpointId: 'checkpoint-2', occurrenceId: 'occurrence-1' },
    })).occurrenceId).toBe('occurrence-1');
  });

  it('does not create GPS state for a staff member who never sent a location', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));
    const result = await recordValidStaffLocation({ organizationId: 'org-1', eventId: 'event-1', staffId: 'staff-1', latitude: -34, longitude: -58, accuracy: 5, timestamp: new Date() });
    expect(result).toEqual({ accepted: false });
  });

  it('persists one operational alert without exposing coordinates', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'event-1', name: 'Evento', status: 'active' }] })
      .mockResolvedValueOnce({ rows: [{ full_name: 'Juan' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'alert-1' }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));
    const result = await executeOperationalAlert({ id: 'execution-1', organization_id: 'org-1', event_id: 'event-1', action_type: 'NOTIFY_ADMINS', trigger_type: 'STAFF_GPS_LOST', trigger_reference: JSON.stringify({ kind: 'gps_lost', staffId: 'staff-1', threshold: 10, lastLocationAt: new Date().toISOString() }) });
    expect(result).toMatchObject({ status: 'queued', alertCreated: true, audience: 'admins' });
    expect(query.mock.calls[2][0]).toContain('ON CONFLICT (organization_id, idempotency_key) DO NOTHING');
    expect(query.mock.calls[2][1]).not.toContain(expect.stringContaining('latitude'));
  });

  it('persists checkpoint transitions through the durable visit path', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'event-1', status: 'active', settings: { checkpoints: [{ id: 'cp-1', name: 'Puesto 1' }] } }] })
      .mockResolvedValueOnce({ rows: [{ full_name: 'Ale' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'visit-1' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ base_limits: { allows_automations: true } }] })
      .mockResolvedValueOnce({ rows: [{ base_limits: { allows_checkpoints: true } }] })
      .mockResolvedValueOnce({ rows: [] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));
    const result = await recordCheckpointTransition({ organizationId: 'org-1', eventId: 'event-1', staffId: 'staff-1', checkpoint: { id: 'cp-1', name: 'Puesto 1' }, isInside: true, timestamp: new Date() });
    expect(result).toMatchObject({ changed: true, entered: true, visitId: 'visit-1', staffName: 'Ale' });
    expect(query.mock.calls[4][0]).toContain('INSERT INTO checkpoint_visits');
    expect(query.mock.calls[5][0]).toContain('INSERT INTO operational_events');
  });

  it('keeps an inside staff member inside through GPS jitter near the radius edge', () => {
    expect(shouldBeInsideCheckpoint({ distanceMeters: 103, radiusMeters: 100, wasInside: true, accuracyMeters: 10 })).toBe(true);
    expect(shouldBeInsideCheckpoint({ distanceMeters: 112, radiusMeters: 100, wasInside: true, accuracyMeters: 10 })).toBe(false);
    expect(shouldBeInsideCheckpoint({ distanceMeters: 103, radiusMeters: 100, wasInside: false, accuracyMeters: 10 })).toBe(false);
  });

  it('does not create another crossing while persisted state remains inside', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'event-1', status: 'active', settings: { checkpoints: [{ id: 'cp-1', name: 'Puesto 1' }] } }] })
      .mockResolvedValueOnce({ rows: [{ full_name: 'Ale' }] })
      .mockResolvedValueOnce({ rows: [{ is_inside: true }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));
    const result = await recordCheckpointTransition({ organizationId: 'org-1', eventId: 'event-1', staffId: 'staff-1', checkpoint: { id: 'cp-1', name: 'Puesto 1' }, isInside: true, timestamp: new Date() });
    expect(result).toEqual({ changed: false });
    expect(query).toHaveBeenCalledTimes(3);
  });

  it('emits checkpoint crossing payloads only to that event location room', () => {
    const { emitCheckpointCrossings } = require('../../src/services/checkpointRealtimeService');
    const emit = vi.fn();
    const io = { to: vi.fn(() => ({ emit })) };
    const emitted = emitCheckpointCrossings(io, 'event-a', [
      { eventId: 'event-a', type: 'enter', checkpointId: 'cp-a', checkpointName: 'Catedral', staffId: 'staff-a', staffName: 'Ale', crossedAt: '2026-10-03T12:00:00.000Z' },
      { eventId: 'event-b', type: 'enter', checkpointId: 'cp-b', checkpointName: 'Other', staffId: 'staff-b', staffName: 'Other Staff', crossedAt: '2026-10-03T12:00:00.000Z' },
    ]);
    expect(emitted).toBe(1);
    expect(io.to).toHaveBeenCalledWith('event:event-a:locations');
    expect(emit).toHaveBeenCalledWith('geofence:alert', expect.objectContaining({ eventId: 'event-a', checkpointId: 'cp-a', staffId: 'staff-a', staffName: 'Ale', checkpointName: 'Catedral' }));
  });
});
