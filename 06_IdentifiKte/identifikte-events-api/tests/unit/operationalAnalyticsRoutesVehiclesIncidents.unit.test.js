import { describe, expect, it } from 'vitest';
const { calculateRouteAnalytics } = require('../../src/services/routeOperationalAnalyticsService');
const { calculateVehicleAnalytics } = require('../../src/services/vehicleOperationalAnalyticsService');
const { calculateIncidentAnalytics } = require('../../src/services/incidentOperationalAnalyticsService');

const event = { status: 'completed', start_date: '2026-01-01T10:00:00Z', end_date: '2026-01-01T18:00:00Z', created_at: '2026-01-01T09:00:00Z' };
const iso = (hour, minute = 0) => `2026-01-01T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`;

describe('operational analytics routes, vehicles and incidents', () => {
  it('keeps route completion ratio distinct from checkpoint-weighted progress', () => {
    const result = calculateRouteAnalytics({ event, routes: [
      { id: 'a', name: 'A', status: 'COMPLETED', checkpoint_items: [{ checkpointId: 'a1' }, { checkpointId: 'a2' }, { checkpointId: 'a3' }, { checkpointId: 'a4' }] },
      { id: 'b', name: 'B', status: 'ACTIVE', checkpoint_items: [{ checkpointId: 'b1' }, { checkpointId: 'b2' }, { checkpointId: 'b3' }, { checkpointId: 'b4' }, { checkpointId: 'b5' }, { checkpointId: 'b6' }] },
    ], visits: ['a1', 'a2', 'a3', 'a4', 'b1', 'b2', 'b3'].map((checkpoint_id) => ({ checkpoint_id, entered_at: iso(12) })), operationalEvents: [{ type: 'ROUTE_COMPLETED', source_entity_id: 'a', occurred_at: iso(12) }] });
    expect(result.summary.completionRatio).toBe(0.5);
    expect(result.summary.checkpointWeightedProgress).toBe(0.7);
    expect(result.routes[1].completed).toBe(false);
  });

  it('does not fabricate progress or duration for a route with no required checkpoints', () => {
    const result = calculateRouteAnalytics({ event, routes: [{ id: 'a', name: 'A', status: 'ACTIVE', checkpoint_items: [] }] });
    expect(result.routes[0].progress).toBeNull();
    expect(result.routes[0].durationSeconds).toBeNull();
    expect(result.summary.checkpointWeightedProgress).toBeNull();
  });

  it('weights vehicle uptime by expected tracking seconds and counts offline episodes', () => {
    const result = calculateVehicleAnalytics({ event, vehicles: [{ id: 'a', name: 'A', status: 'ACTIVE', tracker_mode: 'STAFF_PHONE' }, { id: 'b', name: 'B', status: 'ACTIVE', tracker_mode: 'STAFF_PHONE' }], assignments: [{ vehicle_id: 'a', starts_at: iso(10), ends_at: iso(18) }, { vehicle_id: 'b', starts_at: iso(17), ends_at: iso(18) }], operationalEvents: [{ source_entity_id: 'a', type: 'VEHICLE_ONLINE', occurred_at: iso(10) }, { source_entity_id: 'a', type: 'VEHICLE_OFFLINE', occurred_at: iso(18) }, { source_entity_id: 'b', type: 'VEHICLE_OFFLINE', occurred_at: iso(18) }] });
    expect(result.summary.expectedSeconds).toBe(9 * 3600);
    expect(result.summary.onlineSeconds).toBe(8 * 3600);
    expect(result.summary.uptimeRatio).toBeCloseTo(8 / 9);
    expect(result.vehicles.find((item) => item.vehicleId === 'b').uptimeRatio).toBe(0);
  });

  it('counts canonical stops/deviations without scanning or fabricating GPS', () => {
    const result = calculateVehicleAnalytics({ event, vehicles: [{ id: 'a', name: 'A', status: 'ACTIVE', tracker_mode: 'STAFF_PHONE' }], assignments: [{ vehicle_id: 'a', starts_at: iso(10), ends_at: iso(18) }], operationalEvents: [{ source_entity_id: 'a', type: 'VEHICLE_ONLINE', occurred_at: iso(10) }], stops: [{ vehicle_id: 'a', started_at: iso(11), ended_at: iso(12) }], deviations: [{ vehicle_id: 'a', type: 'VEHICLE_ROUTE_DEVIATED', occurrence_id: 'd1', occurred_at: iso(13), metadata: { occurrenceId: 'd1' } }, { vehicle_id: 'a', type: 'VEHICLE_ROUTE_DEVIATED', occurrence_id: 'd1', occurred_at: iso(13), metadata: { occurrenceId: 'd1' } }, { vehicle_id: 'a', type: 'VEHICLE_ROUTE_RECOVERED', occurrence_id: 'd1', occurred_at: iso(14), metadata: { occurrenceId: 'd1' } }] });
    expect(result.vehicles[0].stoppedEpisodes).toBe(1);
    expect(result.vehicles[0].stoppedSeconds).toBe(3600);
    expect(result.vehicles[0].deviationCount).toBe(1);
    expect(result.vehicles[0].deviationSeconds).toBe(3600);
  });

  it('counts incidents by lifecycle and uses resolved incidents only for resolution metrics', () => {
    const result = calculateIncidentAnalytics({ event, incidents: [{ id: 'a', severity: 'HIGH', status: 'RESOLVED', created_at: iso(10), resolved_at: iso(10, 10) }, { id: 'b', severity: 'CRITICAL', status: 'RESOLVED', created_at: iso(11), resolved_at: iso(11, 30) }, { id: 'c', severity: 'LOW', status: 'OPEN', created_at: iso(12), resolved_at: null }], severityEvents: [] });
    expect(result.summary.total).toBe(3);
    expect(result.summary.resolved).toBe(2);
    expect(result.summary.unresolved).toBe(1);
    expect(result.summary.resolutionRatio).toBeCloseTo(2 / 3);
    expect(result.summary.averageResolutionSeconds).toBe(1200);
    expect(result.summary.medianResolutionSeconds).toBe(1200);
    expect(result.summary.critical).toBe(1);
  });

  it('does not count incidents created outside the operational window or invent negative durations', () => {
    const result = calculateIncidentAnalytics({ event, incidents: [{ id: 'a', severity: 'LOW', status: 'RESOLVED', created_at: iso(9), resolved_at: iso(10) }, { id: 'b', severity: 'LOW', status: 'RESOLVED', created_at: iso(17), resolved_at: iso(16) }] });
    expect(result.summary.total).toBe(1);
    expect(result.summary.averageResolutionSeconds).toBeNull();
    expect(result.incidents[0].resolutionSeconds).toBeNull();
  });
});
