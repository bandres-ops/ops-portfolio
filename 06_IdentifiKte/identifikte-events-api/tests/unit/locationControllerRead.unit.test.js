import { afterEach, describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { getLocations } = require('../../src/controllers/locationController');

describe('staff location read scope', () => {
  afterEach(() => vi.restoreAllMocks());

  it('returns the active event staff roster and latest locations within the request organization', async () => {
    const query = vi.spyOn(db, 'query').mockResolvedValue({ rows: [], rowCount: 0 });
    const req = { params: { eventId: 'event-a' }, query: {}, user: { organizationId: 'org-a' } };
    const res = { json: vi.fn() };

    await getLocations(req, res, vi.fn());

    expect(query).toHaveBeenCalledWith(expect.stringContaining('s.organization_id = $2'), ['event-a', 'org-a']);
    expect(query.mock.calls[0][0]).toContain('sl.organization_id = $2');
    expect(res.json).toHaveBeenCalledWith({ success: true, data: { locations: [], count: 0 } });
  });

  it('scopes historical tracks and their staff join to the same organization', async () => {
    const query = vi.spyOn(db, 'query').mockResolvedValue({ rows: [], rowCount: 0 });
    const req = { params: { eventId: 'event-a' }, query: { history: 'true', hours: '6' }, user: { organizationId: 'org-a' } };
    const res = { json: vi.fn() };

    await getLocations(req, res, vi.fn());

    expect(query).toHaveBeenCalledWith(expect.stringContaining('sl.organization_id = $2'), ['event-a', 'org-a', 6]);
    expect(query.mock.calls[0][0]).toContain('s.organization_id = sl.organization_id');
    expect(res.json).toHaveBeenCalledWith({ success: true, data: { locations: [], count: 0, hoursBack: 6 } });
  });

  it('rejects requests without an organization context', async () => {
    const query = vi.spyOn(db, 'query');
    const next = vi.fn();

    await getLocations({ params: { eventId: 'event-a' }, query: {}, user: {} }, { json: vi.fn() }, next);

    expect(query).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'FORBIDDEN' }));
  });
});
