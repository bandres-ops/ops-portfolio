import { describe, expect, it, vi, beforeEach } from 'vitest';

const query = vi.fn();
const withTenantTransaction = vi.fn(async (_organizationId, callback) => callback({ query }));
const db = require('../../src/config/database');
const eventSettingsRepository = require('../../src/repositories/EventSettingsRepository');

describe('operations overview', () => {
  beforeEach(() => {
    query.mockReset();
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(withTenantTransaction);
    vi.spyOn(eventSettingsRepository, 'getCheckpoints').mockResolvedValue({ checkpoints: [{ id: 'cp-1' }] });
    query
      .mockResolvedValueOnce({ rows: [{ id: 'event-a', name: 'Evento A', status: 'active' }] })
      .mockResolvedValueOnce({ rows: [{ total: 2, live: 1, stale: 1, lost: 0, not_started: 0 }] })
      .mockResolvedValueOnce({ rows: [{ total: 2, visited: 1, visits: 3 }] })
      .mockResolvedValueOnce({ rows: [{ open: 1, critical: 0, acknowledged: 0 }] })
      .mockResolvedValueOnce({ rows: [{ id: 'alert-1', title: 'GPS perdido', severity: 'WARNING', status: 'OPEN' }] })
      .mockResolvedValueOnce({ rows: [{ open: 1, in_progress: 0, critical: 0 }] })
      .mockResolvedValueOnce({ rows: [{ id: 'incident-1', title: 'Acceso norte', severity: 'HIGH', status: 'OPEN' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'activity-1', type: 'CHECKPOINT_REACHED', checkpoint_id: 'cp-1', checkpoint_name: 'Morón', staff_name: 'Ale', occurred_at: '2026-08-25T18:00:00.000Z', metadata: { checkpointName: 'Morón' } }] });
  });

  it('keeps the overview event-scoped and returns server-side summaries', async () => {
    const { getOperationsOverview } = await import('../../src/controllers/operationsController.js');
    const req = { params: { eventId: 'event-a' }, user: { organizationId: 'org-a' } };
    const res = { json: vi.fn() };
    const next = vi.fn();

    await getOperationsOverview(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: expect.objectContaining({
        event: expect.objectContaining({ id: 'event-a' }),
        staff: expect.objectContaining({ total: 2, live: 1 }),
        checkpoints: expect.objectContaining({ total: 1, visited: 1 }),
        alerts: expect.objectContaining({ open: 1 }),
        incidents: expect.objectContaining({ open: 1 }),
        recentActivity: [expect.objectContaining({ title: 'Checkpoint cruzado', message: 'Ale cruzó Morón' })],
      }),
    }));
    expect(withTenantTransaction).toHaveBeenCalledWith('org-a', expect.any(Function));
    expect(query.mock.calls.some(([sql]) => String(sql).includes('event_id = $2'))).toBe(true);
    expect(query.mock.calls.some(([sql]) => String(sql).includes("source_type <> 'incident'"))).toBe(true);
  });
});
