import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const repository = require('../../src/repositories/FinanceRepository.js');

describe('financial metrics and soft-deleted registrations', () => {
  it('excludes logically deleted registrations from every event and organization metric query', async () => {
    const query = vi.spyOn(repository, 'query').mockResolvedValue({ rows: [] });

    await repository.getSummaryMetrics('event-a', null);
    await repository.getMonthlyMetrics('event-a', null);
    await repository.getDailyMetrics('event-a', null);
    await repository.getAddonTimelineRecords('event-a', null);
    await repository.getRecentMovements('event-a', null);
    await repository.getEventMetrics('event-a', null);
    await repository.getCategoryMetrics('event-a', null);

    const sqlByQuery = query.mock.calls.map(([sql]) => String(sql));
    expect(sqlByQuery[0]).toContain('r.deleted_at IS NULL');
    expect(sqlByQuery[1]).toContain('r.deleted_at IS NULL');
    expect(sqlByQuery[2]).toContain('r.deleted_at IS NULL');
    expect(sqlByQuery[3]).toContain('r.deleted_at IS NULL');
    expect(sqlByQuery[4]).toContain('r.deleted_at IS NULL');
    expect(sqlByQuery[5]).toContain('r.deleted_at IS NULL');
    expect(sqlByQuery[6]).toContain('r.deleted_at IS NULL');
  });

  it('keeps events with no remaining registrations in the event metrics result', async () => {
    const query = vi.spyOn(repository, 'query').mockResolvedValue({ rows: [] });

    await repository.getEventMetrics('event-a', null);

    expect(query.mock.calls[0][0]).toContain('LEFT JOIN registrations r ON r.event_id = e.id AND r.deleted_at IS NULL');
  });
});
