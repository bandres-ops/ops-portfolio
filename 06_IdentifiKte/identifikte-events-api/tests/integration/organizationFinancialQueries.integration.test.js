import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import './setup.js';

const db = require('./testDatabase');
const helpers = require('./helpers');
const { runWithTenantContext } = require('../../src/middleware/tenantContext');
const { getOrganizationFinancialSummary } = require('../../src/controllers/organizationFinancialController');
const { getOrganizationLogs } = require('../../src/controllers/metricsController');
let organizationId;
let adminId;
beforeAll(() => helpers.prepareDatabase());
beforeEach(async () => {
  await helpers.resetDatabase();
  const fixture = await helpers.seedBaseFixtures();
  organizationId = fixture.admin.organization_id;
  adminId = fixture.admin.id;
});
afterAll(() => db.pool.end());

describe('organization SQL queries against the migrated PostgreSQL schema', () => {
  it('executes the complete financial summary query for an organization without sales', async () => {
    const res = { json: vi.fn() }; const next = vi.fn();
    await runWithTenantContext({ scope: 'tenant', organizationId }, () =>
      getOrganizationFinancialSummary({ user: { organizationId }, query: {} }, res, next));
    expect(next).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });
  it('keeps the log date response while reading audit_logs.timestamp', async () => {
    await db.query(`INSERT INTO audit_logs(action,entity,organization_id,user_id,role)
      VALUES('audit-fixture','test',$1,$2,'admin')`, [organizationId, adminId]);
    const res = { json: vi.fn() }; const next = vi.fn();
    await runWithTenantContext({ scope: 'tenant', organizationId }, () => getOrganizationLogs({}, res, next));
    expect(next).not.toHaveBeenCalled();
    expect(res.json.mock.calls[0][0].data).toContainEqual(expect.objectContaining({
      type: 'audit', description: 'audit-fixture on test', date: expect.any(Date),
    }));
  });
});
