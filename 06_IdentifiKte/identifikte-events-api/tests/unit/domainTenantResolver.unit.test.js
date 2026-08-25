import { afterEach, describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { tenantStore } = require('../../src/middleware/tenantContext');
const { domainTenantResolver, invalidateDomainCache } = require('../../src/middleware/domainTenantResolver');

afterEach(() => vi.restoreAllMocks());

const runResolver = async (hostname, rows) => {
  invalidateDomainCache(hostname);
  vi.spyOn(db, 'query').mockResolvedValue({ rows });
  let nextContext;
  await tenantStore.run({ scope: 'public' }, () => domainTenantResolver(
    { hostname },
    {},
    () => { nextContext = tenantStore.getStore(); }
  ));
  return nextContext;
};

describe('domain tenant resolver', () => {
  it('does not resolve an unverified custom domain', async () => {
    const context = await runResolver('events.example.com', []);
    expect(context).toMatchObject({ scope: 'public' });
    expect(db.query).toHaveBeenCalledWith(expect.stringContaining("custom_domain_status = 'ACTIVE'"), ['events.example.com']);
  });

  it('resolves only an ACTIVE custom domain', async () => {
    const context = await runResolver('events.example.com', [{ id: 'org-a' }]);
    expect(context).toMatchObject({ scope: 'tenant', organizationId: 'org-a' });
  });

  it('preserves internal slug routing without treating dotted hosts as slugs', async () => {
    const context = await runResolver('org-a', [{ id: 'org-a' }]);
    expect(context).toMatchObject({ scope: 'tenant', organizationId: 'org-a' });
  });
});
