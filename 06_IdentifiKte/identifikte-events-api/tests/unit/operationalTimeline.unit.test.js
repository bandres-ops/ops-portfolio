import { describe, expect, it, vi, beforeEach } from 'vitest';

const db = require('../../src/config/database');
const { listOperationalTimeline, serializeOperationalEvent } = require('../../src/services/operationalTimelineService');

describe('operational timeline', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('serializes operational events into a safe human DTO', () => {
    const dto = serializeOperationalEvent({
      id: 'event-1', type: 'STAFF_GPS_LOST', occurred_at: '2026-08-25T21:00:00.000Z',
      actor_staff_id: 'staff-1', staff_name: 'Juan', metadata: { lastLocationAt: '2026-08-25T20:50:00.000Z', latitude: -34.6, longitude: -58.4 },
    });

    expect(dto).toMatchObject({
      id: 'event-1', type: 'STAFF_GPS_LOST', category: 'GPS', title: 'Juan perdió señal GPS',
      subject: { type: 'staff', id: 'staff-1' },
    });
    expect(JSON.stringify(dto)).not.toContain('-34.6');
    expect(dto.metadata).toBeUndefined();
  });

  it('renders route staff assignment events without exposing extra personal data', () => {
    const dto = serializeOperationalEvent({
      id: 'route-event-1', type: 'ROUTE_STAFF_ASSIGNED', occurred_at: '2026-08-25T21:00:00.000Z',
      source_entity_id: 'route-1', route_name: 'Ruta Norte',
      metadata: { staffName: 'Juan Pérez', staffId: 'staff-1', email: 'juan@example.com' },
    });

    expect(dto).toMatchObject({
      type: 'ROUTE_STAFF_ASSIGNED', category: 'ROUTES', title: 'Juan Pérez fue asignado a Ruta Norte',
      subject: { type: 'route', id: 'route-1' },
    });
    expect(JSON.stringify(dto)).not.toContain('juan@example.com');
    expect(dto.metadata).toBeUndefined();
  });

  it('renders persisted checkpoint crossings as useful activity', () => {
    expect(serializeOperationalEvent({
      id: 'crossing-1', type: 'CHECKPOINT_REACHED', occurred_at: '2026-08-25T21:00:00.000Z',
      actor_staff_id: 'staff-1', staff_name: 'Ale', checkpoint_id: 'cp-1',
      checkpoint_name: 'Morón', metadata: { checkpointName: 'Morón' },
    })).toMatchObject({ category: 'CHECKPOINTS', title: 'Checkpoint cruzado', message: 'Ale cruzó Morón' });
  });

  it('uses persisted incident and route actor names when available', () => {
    expect(serializeOperationalEvent({
      id: 'incident-event', type: 'INCIDENT_CREATED', occurred_at: '2026-08-25T21:00:00.000Z',
      source_entity_id: 'incident-1', incident_title: 'Emergencia médica', event_actor_name: 'Ale', metadata: {},
    })).toMatchObject({ title: 'Incidente reportado', message: 'Ale reportó Emergencia médica' });
    expect(serializeOperationalEvent({
      id: 'route-event', type: 'ROUTE_ACTIVATED', occurred_at: '2026-08-25T21:00:00.000Z',
      source_entity_id: 'route-1', route_name: 'Ruta Norte', event_actor_name: 'Nacho', metadata: {},
    })).toMatchObject({ title: 'Ruta activada', message: 'Nacho activó Ruta Norte' });
  });

  it('renders vehicle route and milestone events as safe human activity', () => {
    expect(serializeOperationalEvent({ id: 'vehicle-event-1', type: 'VEHICLE_ROUTE_DEVIATED', occurred_at: '2026-08-25T21:00:00.000Z', source_entity_id: 'vehicle-1', metadata: { vehicleName: 'Bus 4', routeId: 'route-1' } })).toMatchObject({ category: 'VEHICLES', title: 'Bus 4 se desvió de la ruta', subject: { type: 'vehicle', id: 'vehicle-1' }, entityRef: { type: 'vehicles', id: 'vehicle-1' } });
    expect(serializeOperationalEvent({ id: 'vehicle-event-2', type: 'VEHICLE_DESTINATION_REACHED', occurred_at: '2026-08-25T21:00:00.000Z', source_entity_id: 'vehicle-1', metadata: { vehicleName: 'Bus 4', checkpointName: 'Destino' } })).toMatchObject({ category: 'VEHICLES', title: 'Bus 4 llegó al destino' });
  });

  it('uses event-scoped cursor pagination and returns a safe DTO', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [
      { id: '00000000-0000-0000-0000-000000000002', type: 'CHECKPOINT_REACHED', checkpoint_id: 'cp-1', occurred_at: '2026-08-25T21:00:00.000Z', actor_staff_id: 'staff-1', staff_name: 'María', metadata: { checkpointName: 'Puesto 3' } },
      { id: '00000000-0000-0000-0000-000000000001', type: 'STAFF_GPS_LOST', occurred_at: '2026-08-25T20:59:00.000Z', actor_staff_id: 'staff-2', staff_name: 'Juan', metadata: {} },
    ] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));

    const result = await listOperationalTimeline({ organizationId: 'org-a', eventId: 'event-a', filters: { type: 'CHECKPOINTS', limit: 1 } });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ title: 'Checkpoint cruzado', message: 'María cruzó Puesto 3' });
    expect(result.hasMore).toBe(true);
    expect(result.nextCursor).toBeTruthy();
    expect(db.withTenantTransaction).toHaveBeenCalledWith('org-a', expect.any(Function));
    expect(query.mock.calls[0][0]).toContain('oe.organization_id = $1');
    expect(query.mock.calls[0][0]).toContain('oe.event_id = $2');
    expect(query.mock.calls[0][0]).toContain('oe.type = ANY');
  });

  it('rejects malformed cursors before querying the database', async () => {
    await expect(listOperationalTimeline({ organizationId: 'org-a', eventId: 'event-a', filters: { cursor: 'bad' } }))
      .rejects.toMatchObject({ code: 'INVALID_CURSOR' });
  });
});
