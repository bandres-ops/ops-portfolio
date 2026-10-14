import { afterEach, describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { tenantStore } = require('../../src/middleware/tenantContext');
const { acceptTransferInTransaction } = require('../../src/controllers/ticketTransferController');

const transferInput = {
  token: 'signed-transfer-token',
  ticketId: 'ticket-1',
  fromEmail: 'from@example.com',
  toEmail: 'to@example.com',
};

const makeClient = ({ finalUpdateFails = false, transferStatus = 'pending' } = {}) => {
  const queries = [];
  const client = {
    queries,
    query: vi.fn(async (sql) => {
      const text = String(sql);
      queries.push(text);

      if (text.includes('FROM ticket_transfers')) {
        return {
          rows: [{
            id: 'transfer-1',
            ticket_id: 'ticket-1',
            from_email: 'from@example.com',
            to_email: 'to@example.com',
            status: transferStatus,
          }],
        };
      }
      if (text.includes('FROM registrations') && text.includes('FOR UPDATE')) {
        return {
          rows: [{
            id: 'ticket-1',
            email: 'from@example.com',
            original_purchaser_email: 'from@example.com',
            checked_in: false,
            payment_status: 'paid',
            event_id: 'event-1',
            qr_code: 'idk:v1:event-1:ticket-1:placeholder',
            qr_generation: 1,
          }],
        };
      }
      if (text.includes('SELECT settings FROM events')) return { rows: [{ settings: { qr_secret: 'test-secret' } }] };
      if (text.includes('UPDATE registrations_base')) {
        if (finalUpdateFails) return Promise.reject(new Error('registration update failed'));
        return { rowCount: 1, rows: [{ id: 'ticket-1', qr_generation: 2 }] };
      }
      if (text.includes('LOWER(email) = $2')) return { rows: [] };
      if (text.includes('FROM attendees')) return { rows: [{ id: 'attendee-1' }] };
      if (text.includes('UPDATE registrations')) {
        return finalUpdateFails ? Promise.reject(new Error('registration update failed')) : { rowCount: 1, rows: [{ id: 'ticket-1' }] };
      }
      if (text.includes('UPDATE ticket_transfers')) return { rowCount: 1, rows: [{ id: 'transfer-1' }] };
      return { rows: [] };
    }),
    release: vi.fn(),
  };
  return client;
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ticket transfer acceptance transaction', () => {
  it('uses one transaction client for the lock and all ownership writes', async () => {
    const client = makeClient();

    const result = await acceptTransferInTransaction(client, transferInput);

    expect(result).toMatchObject({ ticketId: 'ticket-1', toEmail: 'to@example.com' });
    expect(result.originalPurchaserEmail).toBe('from@example.com');
    expect(result.currentHolderEmail).toBe('from@example.com');
    expect(client.queries.filter((sql) => sql.includes('FOR UPDATE'))).toHaveLength(3);
    expect(client.queries.some((sql) => sql.includes('UPDATE registrations'))).toBe(true);
    expect(client.queries.find((sql) => sql.includes('UPDATE registrations_base'))).toMatch(/participant_profile_id\s*=\s*NULL/);
    expect(client.queries.some((sql) => sql.includes('UPDATE ticket_transfers'))).toBe(true);
    expect(client.queries).not.toContain('BEGIN');
    expect(client.queries).not.toContain('COMMIT');
  });

  it('rolls back the real transaction when a later mutation fails', async () => {
    const client = makeClient({ finalUpdateFails: true });
    vi.spyOn(db.rawPool, 'connect').mockResolvedValue(client);

    await expect(
      tenantStore.run({ scope: 'public' }, () => db.withTransaction(
        (transactionClient) => acceptTransferInTransaction(transactionClient, transferInput)
      ))
    ).rejects.toThrow('registration update failed');

    expect(client.queries[0]).toBe('BEGIN');
    expect(client.queries).toContain('ROLLBACK');
    expect(client.queries).not.toContain('COMMIT');
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('rejects an already completed transfer before mutating the ticket', async () => {
    const client = makeClient({ transferStatus: 'accepted' });

    await expect(acceptTransferInTransaction(client, transferInput))
      .rejects.toMatchObject({ code: 'TRANSFER_NOT_PENDING', statusCode: 409 });

    expect(client.queries).toHaveLength(1);
    expect(client.queries[0]).toContain('FOR UPDATE');
  });
});
