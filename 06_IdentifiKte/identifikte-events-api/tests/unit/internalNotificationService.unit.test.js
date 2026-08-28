import { describe, expect, it, vi } from 'vitest';

const { createIncidentAssignmentNotification, listForUser, markReadForUser } = require('../../src/services/internalNotificationService');

describe('internal notification service', () => {
  it('creates an assignment notification with a stable idempotency key', async () => {
    const client = { query: vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'staff-1', user_id: 'user-1' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'notification-1', type: 'INCIDENT_ASSIGNED', event_id: 'event-1', entity_id: 'incident-1', title: 'Nuevo incidente asignado', message: 'Micro · Severidad alta', created_at: new Date(), read_at: null }] }) };
    const result = await createIncidentAssignmentNotification(client, {
      organizationId: 'org-1', eventId: 'event-1', incident: { id: 'incident-1', assigned_staff_id: 'staff-1', assignment_version: 2, title: 'Micro', severity: 'HIGH' },
    });
    expect(result.staffId).toBe('staff-1');
    expect(client.query.mock.calls[1][1]).toContain('incident-assignment:incident-1:staff-1:2');
  });

  it('lists only the authenticated staff notifications', async () => {
    const client = { query: vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'staff-1' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'notification-1', type: 'INCIDENT_ASSIGNED', event_id: 'event-1', entity_id: 'incident-1', title: 'Nuevo incidente asignado', message: 'Micro', created_at: new Date(), read_at: null }] }) };
    const result = await listForUser({ client, organizationId: 'org-1', userId: 'user-1' });
    expect(result.items).toHaveLength(1);
    expect(client.query.mock.calls[1][0]).toContain('recipient_staff_id = $2');
  });

  it('marks read only when the notification belongs to the authenticated staff user', async () => {
    const client = { query: vi.fn().mockResolvedValueOnce({ rows: [{ id: 'notification-1', type: 'INCIDENT_ASSIGNED', event_id: 'event-1', entity_id: 'incident-1', title: 'Nuevo incidente asignado', message: 'Micro', created_at: new Date(), read_at: new Date() }] }) };
    const result = await markReadForUser({ client, organizationId: 'org-1', userId: 'user-1', notificationId: 'notification-1' });
    expect(result.readAt).toBeTruthy();
    expect(client.query.mock.calls[0][0]).toContain('s.user_id = $3');
  });
});
