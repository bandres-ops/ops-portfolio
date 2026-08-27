import { describe, expect, it } from 'vitest';
const { calculateStaffAnalytics } = require('../../src/services/staffOperationalAnalyticsService');
const { calculateGpsAnalytics } = require('../../src/services/staffGpsAnalyticsService');
const { calculateCheckpointAnalytics } = require('../../src/services/checkpointOperationalAnalyticsService');

const event = { status: 'completed', start_date: '2026-01-01T10:00:00Z', end_date: '2026-01-01T18:00:00Z', created_at: '2026-01-01T09:00:00Z' };
const iso = (hour, minute = 0) => `2026-01-01T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`;

describe('operational analytics staff, GPS and checkpoints', () => {
  it('calculates staff availability with explicit assignment windows and weighted event totals', () => {
    const result = calculateStaffAnalytics({
      event,
      staff: [
        { id: 'a', full_name: 'A', created_at: iso(10) },
        { id: 'b', full_name: 'B', created_at: iso(14) },
      ],
      transitions: [
        { staff_id: 'a', state: 'ONLINE', at: iso(10) }, { staff_id: 'a', state: 'OFFLINE', at: iso(14) },
        { staff_id: 'a', state: 'ONLINE', at: iso(15) }, { staff_id: 'a', state: 'OFFLINE', at: iso(18) },
        { staff_id: 'b', state: 'ONLINE', at: iso(14) }, { staff_id: 'b', state: 'OFFLINE', at: iso(18) },
      ],
    });
    expect(result.staff[0].expectedSeconds).toBe(28800);
    expect(result.staff[0].onlineSeconds).toBe(25200);
    expect(result.staff[0].availabilityRatio).toBe(0.875);
    expect(result.staff[1].expectedSeconds).toBe(14400);
    expect(result.summary.expectedSeconds).toBe(43200);
    expect(result.summary.onlineSeconds).toBe(39600);
    expect(result.summary.availabilityRatio).toBeCloseTo(11 / 12);
    expect(result.summary.availabilityRatio).not.toBeCloseTo((0.875 + 1) / 2);
  });

  it('does not penalize time before a mid-event assignment or double-count duplicate transitions', () => {
    const result = calculateStaffAnalytics({
      event,
      staff: [{ id: 'a', full_name: 'A', created_at: iso(14) }],
      transitions: [
        { staff_id: 'a', state: 'ONLINE', at: iso(14) }, { staff_id: 'a', state: 'ONLINE', at: iso(14) },
        { staff_id: 'a', state: 'OFFLINE', at: iso(18) }, { staff_id: 'a', state: 'OFFLINE', at: iso(18) },
      ],
    });
    expect(result.staff[0].expectedSeconds).toBe(14400);
    expect(result.staff[0].onlineSeconds).toBe(14400);
    expect(result.staff[0].onlineSessions).toBe(1);
  });

  it('weights GPS uptime by expected seconds and separates no expectation from valid zero uptime', () => {
    const result = calculateGpsAnalytics({
      event,
      staff: [
        { id: 'a', full_name: 'A', created_at: iso(10) },
        { id: 'b', full_name: 'B', created_at: iso(17) },
        { id: 'c', full_name: 'C', created_at: iso(10) },
      ],
      tracking: [{ staff_id: 'a' }, { staff_id: 'b' }],
      transitions: [
        { staff_id: 'a', state: 'AVAILABLE', at: iso(10) }, { staff_id: 'a', state: 'UNAVAILABLE', at: iso(12) }, { staff_id: 'a', state: 'AVAILABLE', at: iso(13) },
      ],
    });
    expect(result.staff).toHaveLength(2);
    expect(result.staff.find((item) => item.staffId === 'b').gpsUptimeRatio).toBe(0);
    expect(result.summary.staffWithZeroGps).toBe(1);
    expect(result.summary.gpsUptimeRatio).toBeCloseTo(25200 / 32400);
    expect(result.summary.gpsUptimeRatio).not.toBeCloseTo(0.5);
  });

  it('classifies checkpoint timing, live due state and required completion without treating no schedule as late', () => {
    const result = calculateCheckpointAnalytics({
      event: { ...event, status: 'active', end_date: iso(18) },
      now: new Date(iso(15)),
      checkpoints: [
        { id: 'one', name: 'One', plannedAt: iso(12) },
        { id: 'two', name: 'Two', plannedAt: iso(16) },
        { id: 'three', name: 'Three' },
      ],
      visits: [{ checkpoint_id: 'one', entered_at: iso(12, 2) }, { checkpoint_id: 'three', entered_at: iso(13) }],
    });
    expect(result.summary.requiredTotal).toBe(3);
    expect(result.summary.requiredReached).toBe(2);
    expect(result.summary.completionRatio).toBeCloseTo(2 / 3);
    expect(result.summary.onTimeCount).toBe(1);
    expect(result.summary.noScheduleCount).toBe(1);
    expect(result.summary.lateCount).toBe(0);
    expect(result.checkpoints.find((item) => item.checkpointId === 'two').classification).toBe('UPCOMING');
    expect(result.checkpoints.find((item) => item.checkpointId === 'three').classification).toBe('NO_SCHEDULE');
  });

  it('keeps route checkpoint instances distinct when the same checkpoint is planned on multiple routes', () => {
    const result = calculateCheckpointAnalytics({
      event,
      checkpoints: [{ id: 'shared', name: 'Shared' }],
      routes: [
        { id: 'r1', name: 'Route 1', checkpoint_items: [{ checkpointId: 'shared' }] },
        { id: 'r2', name: 'Route 2', checkpoint_items: [{ checkpointId: 'shared' }] },
      ],
      visits: [],
    });
    expect(result.checkpoints.map((item) => item.checkpointInstanceId)).toEqual(['r1:shared', 'r2:shared']);
  });
});
