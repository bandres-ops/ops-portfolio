import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getEventAdvancedAnalytics } = require('../../src/services/advancedAnalyticsService.js');

describe('advanced analytics', () => {
  it('uses one aggregate query and advertises only persisted data capabilities', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [{ sales_by_hour: [], payment_status_by_hour: [], entry_throughput: [], scanner_performance: [], event_comparison: [] }] }) };

    const result = await getEventAdvancedAnalytics('event-a', client);

    expect(client.query).toHaveBeenCalledTimes(1);
    expect(client.query.mock.calls[0][1]).toEqual(['event-a']);
    expect(client.query.mock.calls[0][0]).toContain('FROM events_base');
    expect(client.query.mock.calls[0][0]).toContain('FROM registrations_base');
    expect(result.capabilities).toMatchObject({
      salesByHour: true,
      paymentStatusByHour: true,
      entryThroughput: true,
      scannerPerformance: true,
      checkpoints: false,
      groups: false,
      gpsOperational: false,
    });
  });

  it('normalizes null aggregate payloads to empty datasets', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [{}] }) };

    const result = await getEventAdvancedAnalytics('event-empty', client);

    expect(result.sales_by_hour).toEqual([]);
    expect(result.payment_status_by_hour).toEqual([]);
    expect(result.entry_throughput).toEqual([]);
    expect(result.scanner_performance).toEqual([]);
    expect(result.event_comparison).toEqual([]);
  });
});
