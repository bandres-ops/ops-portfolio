import { describe, expect, it, vi } from 'vitest';
const { getCheckpointVisitSummaries } = require('../../src/services/checkpointVisitSummaryService');

describe('checkpoint visit history summary', () => {
  it('groups historical crossings by checkpoint and staff without filtering exited visits', async () => {
    const db = { query: vi.fn().mockResolvedValue({ rows: [
      { checkpoint_id: 'cp-a', staff_id: 'ale', staff_name: 'Ale', last_crossed_at: '2026-10-03T12:21:00Z', crossing_count: 2 },
      { checkpoint_id: 'cp-a', staff_id: 'nacho', staff_name: 'Nacho', last_crossed_at: '2026-10-03T11:54:00Z', crossing_count: 1 },
      { checkpoint_id: 'cp-b', staff_id: 'ale', staff_name: 'Ale', last_crossed_at: '2026-10-03T12:30:00Z', crossing_count: 1 },
    ] }) };

    const result = await getCheckpointVisitSummaries(db, 'event-a');

    expect(db.query.mock.calls[0][0]).toContain('WHERE cv.event_id = $1');
    expect(db.query.mock.calls[0][0]).not.toContain('exited_at IS NULL');
    expect(db.query.mock.calls[0][1]).toEqual(['event-a']);
    expect(result.get('cp-a')).toEqual([
      { staffId: 'ale', staffName: 'Ale', lastCrossedAt: '2026-10-03T12:21:00Z', crossingCount: 2 },
      { staffId: 'nacho', staffName: 'Nacho', lastCrossedAt: '2026-10-03T11:54:00Z', crossingCount: 1 },
    ]);
    expect(result.get('cp-b')).toHaveLength(1);
  });
});
