import { describe, expect, it, vi, beforeEach } from 'vitest';

const db = require('../../src/config/database');
const { listAlerts, updateAlert, serializeAlert } = require('../../src/services/alertCenterService');

const baseAlert = {
  id: '00000000-0000-0000-0000-000000000001', event_id: 'event-1', source_type: 'incident', source_id: 'incident-1',
  severity: 'CRITICAL', status: 'OPEN', title: 'Incidente crítico', message: 'Requiere atención', created_at: '2026-08-25T21:00:00.000Z',
  acknowledged_at: null, acknowledged_by: null, resolved_at: null, resolved_by: null, assigned_staff_id: null, resolution_note: null,
  priority_rank: 0, incident_id: 'incident-1', incident_title: 'Acceso norte', incident_latitude: null, incident_longitude: null,
};

describe('alert center', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('serializes alerts without exposing internal metadata', () => {
    const dto = serializeAlert({ ...baseAlert, source_type: 'automation_operations', trigger_reference: JSON.stringify({ staffId: 'staff-1', token: 'secret' }) });
    expect(dto).toMatchObject({ sourceType: 'gps', subjectStaffId: 'staff-1', status: 'OPEN' });
    expect(JSON.stringify(dto)).not.toContain('secret');
    expect(dto.automation_execution_id).toBeUndefined();
  });

  it('lists event-scoped alerts with priority cursor pagination', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [baseAlert, { ...baseAlert, id: '00000000-0000-0000-0000-000000000002', severity: 'INFO', priority_rank: 2 }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));
    const result = await listAlerts({ organizationId: 'org-a', eventId: 'event-1', filters: { limit: 1 } });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].severity).toBe('CRITICAL');
    expect(result.hasMore).toBe(true);
    expect(result.nextCursor).toBeTruthy();
    expect(query.mock.calls[0][0]).toContain('ia.organization_id = $1');
    expect(query.mock.calls[0][0]).toContain('ORDER BY');
  });

  it('can exclude incident mirror alerts without changing alert workflow records', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));
    await listAlerts({ organizationId: 'org-a', eventId: 'event-1', filters: { excludeSourceType: 'incident' } });
    expect(query.mock.calls[0][0]).toContain('ia.source_type <>');
    expect(query.mock.calls[0][1]).toContain('incident');
  });

  it('acknowledges once and persists an operational event', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [baseAlert] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ ...baseAlert, status: 'ACKNOWLEDGED', acknowledged_by: 'user-1', acknowledged_at: '2026-08-25T21:01:00.000Z' }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));
    const result = await updateAlert({ organizationId: 'org-a', eventId: 'event-1', alertId: baseAlert.id, actorId: 'user-1', input: { command: 'ACKNOWLEDGE' } });
    expect(result.status).toBe('ACKNOWLEDGED');
    expect(query.mock.calls.some(([sql]) => String(sql).includes('UPDATE internal_alerts SET status = \'ACKNOWLEDGED\''))).toBe(true);
    expect(query.mock.calls.some(([sql]) => String(sql).includes('INSERT INTO operational_events'))).toBe(true);
    expect(query.mock.calls.some(([, params]) => Array.isArray(params) && params.includes('ALERT_ACKNOWLEDGED'))).toBe(true);
  });

  it('rejects resolving an already resolved alert transition only through commands', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [{ ...baseAlert, status: 'RESOLVED' }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));
    await expect(updateAlert({ organizationId: 'org-a', eventId: 'event-1', alertId: baseAlert.id, actorId: 'user-1', input: { command: 'ACKNOWLEDGE' } })).rejects.toMatchObject({ code: 'INVALID_ALERT_TRANSITION' });
  });
});
