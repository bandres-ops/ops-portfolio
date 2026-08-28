import { describe, expect, it, vi, beforeEach } from 'vitest';

const db = require('../../src/config/database');
const { INCIDENT_TYPES, INCIDENT_SEVERITIES, VALID_TRANSITIONS, createIncident, updateIncident } = require('../../src/services/incidentService');

describe('incident service', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('exposes controlled catalogs and valid lifecycle transitions', () => {
    expect(INCIDENT_TYPES).toContain('MEDICAL');
    expect(INCIDENT_SEVERITIES).toContain('CRITICAL');
    expect(VALID_TRANSITIONS.OPEN).toEqual(['IN_PROGRESS', 'RESOLVED', 'CANCELLED']);
    expect(VALID_TRANSITIONS.RESOLVED).toEqual([]);
  });

  it('creates an incident, operational event and one idempotent alert', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'event-1', name: 'Evento', status: 'active' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'staff-1', user_id: 'user-staff-1', full_name: 'Staff A' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'incident-1' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'incident-1', type: 'MEDICAL', severity: 'CRITICAL', title: 'Asistencia', status: 'OPEN', assigned_staff_id: 'staff-1', assignment_version: 1 }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'staff-1', user_id: 'user-staff-1' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'notification-1', type: 'INCIDENT_ASSIGNED', event_id: 'event-1', entity_id: 'incident-1', title: 'Nuevo incidente asignado', message: 'Asistencia · Severidad critical', created_at: new Date(), read_at: null }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));

    const incident = await createIncident({
      organizationId: 'org-1', eventId: 'event-1', actorId: 'user-1',
      input: { type: 'MEDICAL', severity: 'CRITICAL', title: 'Asistencia', description: 'Requiere apoyo', assignedStaffId: 'staff-1' },
    });

    expect(incident).toMatchObject({ id: 'incident-1', status: 'OPEN' });
    expect(query.mock.calls.some(([sql]) => String(sql).includes('INSERT INTO operational_events'))).toBe(true);
    expect(query.mock.calls.some(([sql]) => String(sql).includes('INSERT INTO internal_alerts'))).toBe(true);
  });

  it('resolves an open incident only with a valid transition and closes its linked alert', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'incident-1', status: 'OPEN', assigned_staff_id: null, resolution_notes: null, cancel_reason: null }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'incident-1', status: 'RESOLVED', resolution_notes: 'Resuelto' }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));

    const incident = await updateIncident({ organizationId: 'org-1', eventId: 'event-1', incidentId: 'incident-1', actorId: 'user-1', input: { status: 'RESOLVED', resolutionNotes: 'Resuelto' } });

    expect(incident.status).toBe('RESOLVED');
    expect(query.mock.calls.some(([sql]) => String(sql).includes("UPDATE internal_alerts SET status = 'RESOLVED'"))).toBe(true);
  });

  it('rejects reopening a closed incident', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [{ id: 'incident-1', status: 'RESOLVED', assigned_staff_id: null, resolution_notes: 'ok', cancel_reason: null }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));

    await expect(updateIncident({ organizationId: 'org-1', eventId: 'event-1', incidentId: 'incident-1', actorId: 'user-1', input: { status: 'OPEN' } }))
      .rejects.toMatchObject({ code: 'INVALID_INCIDENT_TRANSITION' });
  });

  it('enforces action permissions in the service, not only in the route', async () => {
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query: vi.fn() }));
    await expect(createIncident({
      organizationId: 'org-1', eventId: 'event-1', actorId: 'user-1', permissions: { 'incident.view': true },
      input: { type: 'OTHER', title: 'Sin permiso', description: '' },
    })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const query = vi.fn().mockResolvedValueOnce({ rows: [{ id: 'incident-1', status: 'OPEN', assigned_staff_id: null, created_by: 'user-1' }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));
    await expect(updateIncident({
      organizationId: 'org-1', eventId: 'event-1', incidentId: 'incident-1', actorId: 'user-1', actorScope: 'staff',
      permissions: { 'incident.view': true }, input: { status: 'IN_PROGRESS' },
    })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
