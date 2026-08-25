import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';

const db = require('../../src/config/database');
const { tenantStore } = require('../../src/middleware/tenantContext');
const { auditAction } = require('../../src/middleware/audit');
const { rejectRegistration } = require('../../src/controllers/adminController');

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
    vi.spyOn(db, 'query').mockImplementation(async (sql) => {
      contexts.push(tenantStore.getStore());
      if (String(sql).includes('UPDATE registrations')) {
        return { rows: [registration], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    });

    const req = {
      params: { eventId: 'event-a', id: 'registration-a', regId: 'registration-a' },
      body: { notes: 'operator note is not copied to audit metadata' },
      user: { id: 'actor-a', role: 'admin' },
    };
    const res = new TestResponse();
    const next = vi.fn();
    let controllerPromise;

    await tenantStore.run({ organizationId: 'org-a', scope: 'tenant' }, async () => {
      auditAction({
        action: 'reject_registration',
        entity: 'registration',
        getEntityId: (request) => request.params.id,
        getEventId: (request) => request.params.eventId,
      })(req, res, () => {
        controllerPromise = rejectRegistration(req, res, next);
      });

      await controllerPromise;
      await new Promise((resolve) => setImmediate(resolve));
    });

    expect(next).not.toHaveBeenCalled();
    expect(res.body).toEqual({ success: true, data: registration });
    expect(db.query).toHaveBeenCalledTimes(2);
    expect(db.query.mock.calls[1][1].slice(0, 8)).toEqual([
      'actor-a',
      'admin',
      'reject_registration',
      'registration',
      'registration-a',
      'event-a',
      null,
      null,
    ]);
    expect(JSON.parse(db.query.mock.calls[1][1][8])).toEqual({
      status: 'rejected',
      duration_ms: expect.any(Number),
      status_code: 200,
    });
    expect(contexts.every((context) => context?.organizationId === 'org-a')).toBe(true);
  });
});
