import { describe, expect, it } from 'vitest';
const registry = require('../../src/services/operationalAnalyticsRegistry');
const math = require('../../src/services/operationalAnalyticsMath');
const { resolveOperationalWindow } = require('../../src/services/operationalAnalyticsWindow');

describe('operational analytics foundation', () => {
  it('exposes versioned definitions with explicit units and sources', () => { const definitions = registry.listMetricDefinitions(); expect(definitions.length).toBeGreaterThanOrEqual(12); expect(registry.getMetricDefinition('staff.gps_uptime').unit).toBe('ratio'); expect(registry.getMetricDefinition('incident.resolution_time').version).toBe('v1'); });
  it('merges overlapping intervals and intersects the analytics window', () => { const merged = math.mergeIntervals([['2026-01-01T10:00:00Z', '2026-01-01T11:00:00Z'], ['2026-01-01T10:30:00Z', '2026-01-01T12:00:00Z']]); expect(math.durationSeconds(merged)).toBe(7200); expect(math.durationSeconds(math.intersectIntervals(merged, ['2026-01-01T10:15:00Z', '2026-01-01T11:15:00Z']))).toBe(3600); });
  it('keeps zero denominators not-applicable', () => { expect(math.boundedRatio(0, 0)).toBeNull(); expect(math.routeProgress({ completedRequired: 0, totalRequired: 0 })).toBeNull(); });
  it('classifies checkpoint timing without inventing a schedule', () => { expect(math.checkpointDelaySeconds({ actualAt: '2026-01-01T12:07:00Z', plannedAt: '2026-01-01T12:00:00Z' })).toBe(420); expect(math.classifyCheckpoint({ actualAt: '2026-01-01T11:54:59Z', plannedAt: '2026-01-01T12:00:00Z' })).toBe('EARLY'); expect(math.classifyCheckpoint({ actualAt: '2026-01-01T12:02:00Z', plannedAt: '2026-01-01T12:00:00Z' })).toBe('ON_TIME'); expect(math.classifyCheckpoint({ actualAt: null, plannedAt: '2026-01-01T12:00:00Z' })).toBe('NOT_REACHED'); expect(math.classifyCheckpoint({ actualAt: '2026-01-01T12:00:00Z', plannedAt: null })).toBe('NO_SCHEDULE'); });
  it('marks live windows provisional and finished windows final', () => { const now = new Date('2026-01-01T13:00:00Z'); expect(resolveOperationalWindow({ event: { status: 'active', start_date: '2026-01-01T10:00:00Z', end_date: '2026-01-01T14:00:00Z' }, now }).status).toBe('PROVISIONAL'); expect(resolveOperationalWindow({ event: { status: 'completed', start_date: '2026-01-01T10:00:00Z', end_date: '2026-01-01T14:00:00Z' }, now }).status).toBe('FINAL'); });
});
