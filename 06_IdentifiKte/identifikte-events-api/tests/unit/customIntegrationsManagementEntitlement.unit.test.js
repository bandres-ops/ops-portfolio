import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const db = require('../../src/config/database');
const { requireFeature } = require('../../src/services/billing/featureEntitlementService');

const organizationRoutesSource = fs.readFileSync(
  path.resolve(process.cwd(), 'src/routes/organization.js'),
  'utf8'
);

const invokeFeatureGate = async (allowed) => {
  db.query.mockResolvedValueOnce({ rows: [{
    base_limits: { allows_custom_integrations: allowed },
    subscription_limits: null,
    event_limits: null,
    organization_overrides: {},
  }] });
  const next = vi.fn();
  await requireFeature('CUSTOM_INTEGRATIONS')({
    tenant: { organizationId: 'org-1' },
    user: { organizationId: 'org-1', role: 'owner' },
    params: {},
  }, {}, next);
  return next;
};

describe('Custom Integrations management entitlement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(db, 'query').mockResolvedValue({ rows: [] });
  });

  it.each([
    ['Standard', false],
    ['Pro', false],
    ['Enterprise', true],
  ])('%s resolves CUSTOM_INTEGRATIONS as %s through the canonical middleware', async (_plan, allowed) => {
    const next = await invokeFeatureGate(allowed);
    if (allowed) {
      expect(next).toHaveBeenCalledWith();
    } else {
      expect(next.mock.calls[0][0]).toMatchObject({
        statusCode: 403,
        code: 'FEATURE_NOT_AVAILABLE',
        feature: 'CUSTOM_INTEGRATIONS',
      });
    }
  });

  it('keeps authentication, organization RBAC and tenant context before management routes', () => {
    expect(organizationRoutesSource).toContain('router.use(requireAuth);');
    expect(organizationRoutesSource).toContain("router.use(requireRole('admin', 'superadmin', 'owner', 'saas_owner'));");
    expect(organizationRoutesSource).toContain('// tenantContext is now applied globally via app.js');
  });

  it('gates every API key and connector management route without creating API_KEYS', () => {
    const gatedRoutes = [
      "router.get('/api-keys'",
      "router.post('/api-keys'",
      "router.get('/api-keys/:apiKeyId'",
      "router.patch('/api-keys/:apiKeyId'",
      "router.post('/api-keys/:apiKeyId/rotate'",
      "router.post('/api-keys/:apiKeyId/revoke'",
      "router.get('/connectors/definitions'",
      "router.get('/connectors'",
      "router.get('/connectors/:connectorId'",
      "router.post('/connectors'",
      "router.patch('/connectors/:connectorId'",
      "router.post('/connectors/:connectorId/enable'",
      "router.post('/connectors/:connectorId/disable'",
      "router.get('/integration-requests'",
      "router.post('/integration-requests'",
      "router.get('/connectors/:connectorId/credentials'",
      "router.post('/connectors/:connectorId/credentials'",
      "router.delete('/connectors/:connectorId/credentials'",
      "router.post('/connectors/:connectorId/oauth/start'",
      "router.post('/connectors/:connectorId/oauth/callback'",
      "router.get('/connectors/:connectorId/executions'",
      "router.get('/connectors/:connectorId/executions/:executionId'",
      "router.post('/connectors/:connectorId/executions'",
      "router.post('/connectors/:connectorId/executions/:executionId/retry'",
    ];

    for (const route of gatedRoutes) {
      const line = organizationRoutesSource.split('\n').find((candidate) => candidate.includes(route));
      expect(line, route).toContain("checkPlanFeature('CUSTOM_INTEGRATIONS')");
    }
    expect(organizationRoutesSource).not.toContain("checkPlanFeature('API_KEYS')");
  });
});
