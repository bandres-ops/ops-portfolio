import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';

const db = require('../../src/config/database');
const { tenantStore } = require('../../src/middleware/tenantContext');
const { rejectRegistration, getEventStats, toRegistrationHistoryEvent } = require('../../src/controllers/adminController');

describe('registration history DTO', () => {
  it('returns only safe, user-facing fields', () => {
    expect(toRegistrationHistoryEvent({
      id: 'audit-1',
      action: 'mark_paid',
      timestamp: '2026-01-01T12:00:00.000Z',
      actor: 'Admin',
      details: { provider_payment_id: 'secret-provider-id', ip: '127.0.0.1' },
    })).toEqual({
      id: 'audit-1',
      type: 'mark_paid',
      label: 'Pago aprobado',
      timestamp: '2026-01-01T12:00:00.000Z',
      actor: 'Admin',
    });
  });
});

class TestResponse extends EventEmitter {
  statusCode = 200;

  json(body) {
    this.body = body;
    this.emit('finish');
    return this;
  }
}

describe('reject registration audit flow', () => {
  it('updates the registration and records tenant/actor-scoped audit metadata', async () => {
    const registration = {
      id: 'registration-a',
      event_id: 'event-a',
      organization_id: 'org-a',
      payment_status: 'failed',
    };
    const contexts = [];
    const client = {
      query: vi.fn(async (sql) => {
        contexts.push(tenantStore.getStore());
        if (String(sql).includes('UPDATE registrations')) {
          return { rows: [registration], rowCount: 1 };
        }
        return { rows: [], rowCount: 1 };
      }),
    };
    vi.spyOn(db, 'withTransaction').mockImplementation(async (callback) => callback(client));

    const req = {
      params: { eventId: 'event-a', id: 'registration-a', regId: 'registration-a' },
      body: { notes: 'operator note is not copied to audit metadata' },
      user: { id: 'actor-a', role: 'admin' },
    };
    const res = new TestResponse();
    const next = vi.fn();
    await tenantStore.run({ organizationId: 'org-a', scope: 'tenant' }, async () => {
      await rejectRegistration(req, res, next);
    });

    expect(next).not.toHaveBeenCalled();
    expect(res.body).toEqual({ success: true, data: registration });
    expect(db.withTransaction).toHaveBeenCalledTimes(1);
    expect(client.query).toHaveBeenCalledTimes(2);
    expect(client.query.mock.calls[1][1].slice(0, 8)).toEqual([
      'actor-a',
      'admin',
      'reject_registration',
      'registration',
      'registration-a',
      'event-a',
      null,
      null,
    ]);
    expect(JSON.parse(client.query.mock.calls[1][1][8])).toEqual({
      status: 'rejected',
      reason: 'operator note is not copied to audit metadata',
    });
    expect(contexts.every((context) => context?.organizationId === 'org-a')).toBe(true);
  });
});

describe('event statistics', () => {
  it('groups registrations without a ticket type under a safe label', async () => {
    const query = vi.spyOn(db, 'query').mockResolvedValue({ rows: [{}] });
    const req = { params: { eventId: 'event-a' } };
    const res = new TestResponse();
    const next = vi.fn();

    await getEventStats(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(query.mock.calls[0][0]).toContain("COALESCE(NULLIF(BTRIM(ticket_type), ''), 'Sin tipo')");
    expect(res.body).toEqual({ success: true, data: {} });
  });

  it('uses the active registration set consistently for event counts, currency totals and breakdowns', async () => {
    const query = vi.spyOn(db, 'query').mockResolvedValue({ rows: [{}] });
    const req = { params: { eventId: 'event-a' } };
    const res = new TestResponse();

    await getEventStats(req, res, vi.fn());

    const sql = String(query.mock.calls[0][0]);
    expect(sql).toContain('WHERE r.event_id = $1 AND r.deleted_at IS NULL GROUP BY 1');
    expect(sql).toContain('source_reg.deleted_at IS NULL');
    expect(sql).toContain('WHERE event_id = $1 AND deleted_at IS NULL');
    expect(sql).toContain('FROM registrations r WHERE event_id = $1 AND deleted_at IS NULL');
    expect(sql).toContain("COUNT(*) FILTER (WHERE r.payment_status IN ('paid', 'manual_approved') AND checked_in = true) AS checked_in");
  });
});
