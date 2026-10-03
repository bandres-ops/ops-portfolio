import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getEventAdvancedAnalytics } = require('../../src/services/advancedAnalyticsService.js');

describe('advanced analytics', () => {
  it('uses one aggregate query and advertises only persisted data capabilities', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [{ sales_by_hour: [], sales_by_ticket_type: [], entry_throughput: [], scanner_performance: [], event_comparison: [] }] }) };

    const result = await getEventAdvancedAnalytics('event-a', client);

    expect(client.query).toHaveBeenCalledTimes(1);
    expect(client.query.mock.calls[0][1]).toEqual(['event-a']);
    expect(client.query.mock.calls[0][0]).toContain('FROM events_base');
    expect(client.query.mock.calls[0][0]).toContain('FROM registrations_base');
    expect(result.capabilities).toMatchObject({
      salesByHour: true,
      salesByTicketType: true,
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
    expect(result.sales_by_ticket_type).toEqual([]);
    expect(result.entry_throughput).toEqual([]);
    expect(result.scanner_performance).toEqual([]);
    expect(result.event_comparison).toEqual([]);
  });

  it('groups monetary hourly sales and event comparisons by transaction currency', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [{
      sales_by_hour: [
        { bucket: '2026-09-01T10:00:00Z', currency: 'ARS', sold: 1, buyer_total: 100 },
        { bucket: '2026-09-01T10:00:00Z', currency: 'USD', sold: 1, buyer_total: 20 },
      ],
      sales_by_ticket_type: [], entry_throughput: [], scanner_performance: [],
      event_comparison: [
        { event_id: 'event-b', currency: 'ARS', gross_ticket_value: 100 },
        { event_id: 'event-b', currency: 'USD', gross_ticket_value: 20 },
      ],
    }] }) };

    const result = await getEventAdvancedAnalytics('event-a', client);
    const sql = client.query.mock.calls[0][0];

    expect(sql).toMatch(/GROUP BY 1, 2/);
    expect(sql).toContain('r.currency');
    expect(result.sales_by_hour).toHaveLength(2);
    expect(result.sales_by_hour.map((row) => row.currency)).toEqual(['ARS', 'USD']);
    expect(result.event_comparison.map((row) => row.currency)).toEqual(['ARS', 'USD']);
  });
});
