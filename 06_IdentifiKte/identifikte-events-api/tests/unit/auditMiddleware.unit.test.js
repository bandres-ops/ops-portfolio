import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { logger } = require('../../src/config/logger');
const { auditAction } = require('../../src/middleware/audit');

const createResponse = () => {
  const response = new EventEmitter();
  response.statusCode = 200;
  return response;
};

afterEach(() => vi.restoreAllMocks());

describe('auditAction persistence handling', () => {
  it('passes the target organization to the audit insert', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const withTenantTransaction = vi.spyOn(db, 'withTenantTransaction')
      .mockImplementation((_organizationId, callback) => callback({ query }));
    const req = {
      user: { id: 'actor-1', role: 'superadmin' },
      auditEntityId: 'event-1',
      auditEventId: 'event-1',
      auditOrganizationId: 'org-owner-1',
      auditDetails: { changed_fields: [] },
      params: {},
    };
    const res = createResponse();

    auditAction({ action: 'edit_event', entity: 'event' })(req, res, vi.fn());
    res.emit('finish');
    await vi.waitFor(() => expect(withTenantTransaction).toHaveBeenCalledOnce());

    expect(withTenantTransaction).toHaveBeenCalledWith('org-owner-1', expect.any(Function));
    expect(query.mock.calls[0][0]).toContain('organization_id');
    expect(query.mock.calls[0][1][9]).toBe('org-owner-1');
    expect(query.mock.calls[0][1].slice(0, 6)).toEqual([
      'actor-1', 'superadmin', 'edit_event', 'event', 'event-1', 'event-1',
    ]);
  });

  it('logs failed writes with a safe summary and does not leak audit details', async () => {
    const canary = 'AUDIT_MUST_NOT_LOG_SECRET_91a7d63f';
    vi.spyOn(db, 'withTenantTransaction').mockRejectedValue(Object.assign(new Error('database write failed'), { code: '23502' }));
    const logError = vi.spyOn(logger, 'error').mockImplementation(() => logger);
    const req = {
      user: { id: 'actor-1', role: 'superadmin', organizationId: 'system-org' },
      auditEntityId: 'event-1',
      auditOrganizationId: 'target-org-1',
      auditDetails: { access_token: canary },
      params: {},
    };
    const res = createResponse();

    auditAction({ action: 'edit_event', entity: 'event' })(req, res, vi.fn());
    res.emit('finish');
    await vi.waitFor(() => expect(logError).toHaveBeenCalledOnce());

    expect(logError).toHaveBeenCalledWith(expect.objectContaining({
      action: 'edit_event',
      entity: 'event',
      actorId: 'actor-1',
      errorCode: '23502',
    }), 'Audit log persistence failed');
    expect(JSON.stringify(logError.mock.calls)).not.toContain(canary);
    expect(JSON.stringify(logError.mock.calls)).not.toContain('database write failed');
  });
});
