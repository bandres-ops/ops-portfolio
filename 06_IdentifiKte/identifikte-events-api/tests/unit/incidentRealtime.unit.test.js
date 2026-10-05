import { afterEach, describe, expect, it, vi } from 'vitest';

const incidentService = require('../../src/services/incidentService');

describe('incident realtime payload', () => {
  afterEach(() => vi.restoreAllMocks());

  it('emits one event scoped update with the incident title and severity', async () => {
    vi.spyOn(incidentService, 'createIncident').mockResolvedValue({
      id: 'incident-a', event_id: 'event-a', status: 'OPEN', severity: 'CRITICAL',
      title: 'Emergencia médica', assignmentNotification: null,
    });
    const emitted = [];
    const io = { to: (room) => ({ emit: (name, payload) => emitted.push({ room, name, payload }) }) };
    const req = {
      params: { eventId: 'event-a' }, body: { type: 'MEDICAL', title: 'Emergencia médica' },
      user: { id: 'user-a', organizationId: 'org-a' }, eventAccess: { permissions: {} },
      get: () => null, app: { get: () => io },
    };
    const res = { status: vi.fn(() => res), json: vi.fn() };
    const { postIncident } = require('../../src/controllers/incidentController');

    await postIncident(req, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(201);
    expect(emitted).toEqual([{
      room: 'event:event-a', name: 'incident.updated',
      payload: expect.objectContaining({ eventId: 'event-a', incidentId: 'incident-a', type: 'created', title: 'Emergencia médica', severity: 'CRITICAL' }),
    }]);
  });
});
