import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getEventAdvancedAnalytics } = require('../../src/services/advancedAnalyticsService.js');

describe('advanced analytics', () => {
  it('uses one aggregate query and advertises only persisted data capabilities', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [{ sales_by_hour: [], entry_throughput: [], scanner_performance: [], event_comparison: [] }] }) };

    const result = await getEventAdvancedAnalytics('event-a', client);

    expect(client.query).toHaveBeenCalledTimes(1);
    expect(client.query.mock.calls[0][1]).toEqual(['event-a']);
    expect(result.capabilities).toMatchObject({
      salesByHour: true,
      entryThroughput: true,
      scannerPerformance: true,
      checkpoints: false,
      groups: false,
      gpsOperational: false,
    });
  });
});
