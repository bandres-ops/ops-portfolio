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

  it('uses event-scoped cursor pagination and returns a safe DTO', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [
      { id: '00000000-0000-0000-0000-000000000002', type: 'CHECKPOINT_REACHED', checkpoint_id: 'cp-1', occurred_at: '2026-08-25T21:00:00.000Z', actor_staff_id: 'staff-1', staff_name: 'María', metadata: { checkpointName: 'Puesto 3' } },
      { id: '00000000-0000-0000-0000-000000000001', type: 'STAFF_GPS_LOST', occurred_at: '2026-08-25T20:59:00.000Z', actor_staff_id: 'staff-2', staff_name: 'Juan', metadata: {} },
    ] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));

    const result = await listOperationalTimeline({ organizationId: 'org-a', eventId: 'event-a', filters: { type: 'CHECKPOINTS', limit: 1 } });

    expect(result.items).toHaveLength(1);
    expect(result.items[0].title).toContain('Puesto 3');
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
