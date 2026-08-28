import { afterEach, describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const featureEntitlementService = require('../../src/services/billing/featureEntitlementService');
const { tenantStore } = require('../../src/middleware/tenantContext');
const { domainTenantResolver, invalidateDomainCache } = require('../../src/middleware/domainTenantResolver');

afterEach(() => vi.restoreAllMocks());

const runResolver = async (hostname, rows) => {
  invalidateDomainCache(hostname);
  vi.spyOn(db, 'query').mockResolvedValue({ rows });
  let nextContext;
  const response = {
    status: vi.fn(() => response),
    set: vi.fn(() => response),
    json: vi.fn(() => response),
  };
  await tenantStore.run({ scope: 'public' }, () => domainTenantResolver(
    { hostname },
    response,
    () => { nextContext = tenantStore.getStore(); }
  ));
  return { context: nextContext, response };
};

describe('domain tenant resolver', () => {
  it('does not resolve an unverified custom domain', async () => {
    const result = await runResolver('events.example.com', [{
      id: 'org-a', custom_domain: 'events.example.com', custom_domain_status: 'PENDING',
    }]);
    expect(result.context).toBeUndefined();
    expect(result.response.status).toHaveBeenCalledWith(404);
  });

  it('resolves an ACTIVE, verified custom domain only when WHITE_LABEL is currently entitled', async () => {
    vi.spyOn(featureEntitlementService, 'hasFeature').mockResolvedValue(true);
    const result = await runResolver('events.example.com', [{
      id: 'org-a', custom_domain: 'events.example.com', custom_domain_status: 'ACTIVE',
      custom_domain_verified_at: '2026-08-28T12:00:00.000Z', status: 'active', deleted_at: null,
    }]);
    expect(result.context).toMatchObject({ scope: 'tenant', organizationId: 'org-a' });
    expect(featureEntitlementService.hasFeature).toHaveBeenCalledWith('org-a', null, 'WHITE_LABEL', db);
  });

  it('denies an ACTIVE custom domain after entitlement downgrade without mutating the domain row', async () => {
    vi.spyOn(featureEntitlementService, 'hasFeature').mockResolvedValue(false);
    const result = await runResolver('events.example.com', [{
      id: 'org-a', custom_domain: 'events.example.com', custom_domain_status: 'ACTIVE',
      custom_domain_verified_at: '2026-08-28T12:00:00.000Z', status: 'active', deleted_at: null,
    }]);
    expect(result.context).toBeUndefined();
    expect(result.response.status).toHaveBeenCalledWith(404);
    expect(db.query).toHaveBeenCalledTimes(1);
  });

  it('fails closed when entitlement resolution fails for a custom host', async () => {
    vi.spyOn(featureEntitlementService, 'hasFeature').mockRejectedValue(new Error('resolver unavailable'));
    const result = await runResolver('events.example.com', [{
      id: 'org-a', custom_domain: 'events.example.com', custom_domain_status: 'ACTIVE',
      custom_domain_verified_at: '2026-08-28T12:00:00.000Z', status: 'active', deleted_at: null,
    }]);
    expect(result.context).toBeUndefined();
    expect(result.response.status).toHaveBeenCalledWith(404);
  });

  it('preserves internal slug routing without treating dotted hosts as slugs', async () => {
    const result = await runResolver('org-a', [{ id: 'org-a' }]);
    expect(result.context).toMatchObject({ scope: 'tenant', organizationId: 'org-a' });
  });

  it('does not match lookalike hosts or fall through to another tenant', async () => {
    const result = await runResolver('events.example.com.attacker.com', [{
      id: 'org-a', custom_domain: 'events.example.com', custom_domain_status: 'ACTIVE',
      custom_domain_verified_at: '2026-08-28T12:00:00.000Z', status: 'active', deleted_at: null,
    }]);
    expect(result.context).toMatchObject({ scope: 'public' });
  });
});
