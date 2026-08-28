import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const db = require('../../src/config/database');
const { requireFeature } = require('../../src/services/billing/featureEntitlementService');

const adminRoutesSource = fs.readFileSync(
  path.resolve(process.cwd(), 'src/routes/admin.js'),
  'utf8'
);

const invokeFeatureGate = async ({ limits, role = 'owner', organizationId = 'org-1', eventId = 'event-1' }) => {
  db.query.mockResolvedValueOnce({ rows: [{
    base_limits: limits,
    subscription_limits: null,
    event_limits: null,
    organization_overrides: {},
  }] });

  const req = {
    params: { eventId },
    tenant: { organizationId },
    user: { organizationId, role },
  };
  const next = vi.fn();
  await requireFeature('LIVE_OPERATIONS')(req, {}, next);
  return next;
};

describe('Live Operations child endpoint entitlements', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(db, 'query').mockResolvedValue({ rows: [] });
  });

  it.each([
    ['Standard', false],
    ['Pro', true],
    ['Enterprise', true],
  ])('%s resolves LIVE_OPERATIONS as %s through the canonical middleware', async (_plan, allowed) => {
    const next = await invokeFeatureGate({
      limits: { allows_live_operations: allowed },
    });

    if (allowed) {
      expect(next).toHaveBeenCalledWith();
    } else {
      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toMatchObject({
        statusCode: 403,
        code: 'FEATURE_NOT_AVAILABLE',
        feature: 'LIVE_OPERATIONS',
      });
    }
  });

  it('keeps the event and RBAC middleware on every child mutation route', () => {
    expect(adminRoutesSource).toContain("router.use('/:eventId', requireAuth, requireEventAccess);");

    for (const route of [
      "router.post('/:eventId/operations/alerts/:alertId/acknowledge'",
      "router.post('/:eventId/operations/alerts/:alertId/resolve'",
      "router.post('/:eventId/operations/alerts/:alertId/assign'",
      "router.post('/:eventId/incidents'",
      "router.patch('/:eventId/incidents/:incidentId'",
    ]) {
      const line = adminRoutesSource.split('\n').find((candidate) => candidate.includes(route));
      expect(line).toContain("checkPlanFeature('LIVE_OPERATIONS')");
      if (route.includes("incidents'")) expect(line).toContain('requirePermission(PERMISSIONS.INCIDENT_CREATE)');
      if (route.includes("incidents/:incidentId'")) expect(line).toContain('requirePermission(PERMISSIONS.INCIDENT_UPDATE_OWN');
    }
  });

  it('applies LIVE_OPERATIONS to every Timeline, Alert and Incident child route', () => {
    const childRoutes = adminRoutesSource
      .split('\n')
      .filter((line) => (
        line.includes("operations/timeline'")
        || line.includes("operations/alerts'")
        || line.includes("operations/alerts/:alertId'")
        || line.includes("operations/alerts/:alertId/")
        || line.includes("/:eventId/incidents'")
        || line.includes("/:eventId/incidents/:incidentId'")
      ));

    expect(childRoutes).toHaveLength(10);
    for (const line of childRoutes) {
      expect(line).toContain("checkPlanFeature('LIVE_OPERATIONS')");
    }
  });
});
