import { describe, expect, it, vi } from 'vitest';

const {
  getRegistrationTransfers,
  toTransferDto,
} = require('../../src/services/ticketTransferHistoryService');

describe('ticket transfer history', () => {
  it('returns a safe DTO without the transfer token', () => {
    const dto = toTransferDto({
      id: 'transfer-1',
      ticket_id: 'registration-1',
      event_id: 'event-1',
      from_email: 'juan@example.com',
      to_email: 'maria@example.com',
      token: 'signed-secret-token',
      status: 'accepted',
      created_at: '2026-08-01T10:00:00.000Z',
      accepted_at: '2026-08-01T11:00:00.000Z',
    });

    expect(dto).toEqual({
      id: 'transfer-1',
      registration_id: 'registration-1',
      event_id: 'event-1',
      status: 'accepted',
      label: 'Entrada transferida',
      from: { email: 'j***@example.com' },
      to: { email: 'm****@example.com' },
      created_at: '2026-08-01T10:00:00.000Z',
      completed_at: '2026-08-01T11:00:00.000Z',
    });
    expect(dto).not.toHaveProperty('token');
  });

  it('scopes the query to the event and registration and preserves chronology', async () => {
    const query = vi.fn().mockResolvedValue({
      rows: [
        {
          id: 'transfer-1',
          ticket_id: 'registration-1',
          event_id: 'event-1',
          from_email: 'a@example.com',
          to_email: 'b@example.com',
          status: 'accepted',
          created_at: '2026-08-01T10:00:00.000Z',
          accepted_at: '2026-08-01T11:00:00.000Z',
        },
        {
          id: 'transfer-2',
          ticket_id: 'registration-1',
          event_id: 'event-1',
          from_email: 'b@example.com',
          to_email: 'c@example.com',
          status: 'pending',
          created_at: '2026-08-02T10:00:00.000Z',
          accepted_at: null,
        },
      ],
    });

    const history = await getRegistrationTransfers({
      eventId: 'event-1',
      registrationId: 'registration-1',
      client: { query },
    });

    expect(query).toHaveBeenCalledWith(expect.stringContaining('t.ticket_id = $1'), [
      'registration-1',
      'event-1',
    ]);
    expect(query.mock.calls[0][0]).toContain('r.event_id = $2');
    expect(history.map((item) => item.id)).toEqual(['transfer-1', 'transfer-2']);
    expect(history[1].status).toBe('pending');
  });
});
