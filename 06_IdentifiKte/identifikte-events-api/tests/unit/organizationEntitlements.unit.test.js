import { describe, expect, it, afterEach } from 'vitest';

const { tenantStore } = require('../../src/middleware/tenantContext');
const {
  resolveFeatureEntitlementOrganizationId,
  resolvePremiumDomainChanges,
} = require('../../src/controllers/organizationController');

const ORG_A = '11111111-1111-4111-8111-111111111111';
const ORG_B = '22222222-2222-4222-8222-222222222222';

describe('organization feature entitlement context', () => {
  afterEach(() => {
    tenantStore.disable();
  });

  it('uses the tenant context for an owner and ignores a client-selected organization', () => {
    tenantStore.enterWith({ scope: 'tenant', organizationId: ORG_A });

    expect(resolveFeatureEntitlementOrganizationId({
      user: { role: 'owner', organizationId: ORG_A },
      query: { organizationId: ORG_B },
    })).toBe(ORG_A);
  });

  it('uses the tenant context for an admin', () => {
    tenantStore.enterWith({ scope: 'tenant', organizationId: ORG_A });

    expect(resolveFeatureEntitlementOrganizationId({
      user: { role: 'admin', organizationId: ORG_A },
      query: {},
    })).toBe(ORG_A);
  });

  it('requires an explicit organization for a global operator', () => {
    tenantStore.enterWith({ scope: 'global', organizationId: null });

    expect(() => resolveFeatureEntitlementOrganizationId({
      user: { role: 'saas_owner' },
      query: {},
    })).toThrowError(expect.objectContaining({
      code: 'ORGANIZATION_CONTEXT_REQUIRED',
      statusCode: 400,
    }));
  });

  it('accepts an explicit organization for a global operator', () => {
    tenantStore.enterWith({ scope: 'global', organizationId: null });

    expect(resolveFeatureEntitlementOrganizationId({
      user: { role: 'saas_owner' },
      query: { organizationId: ORG_B },
    })).toBe(ORG_B);
  });

  it('rejects an invalid explicit organization for a global operator', () => {
    tenantStore.enterWith({ scope: 'global', organizationId: null });

    expect(() => resolveFeatureEntitlementOrganizationId({
      user: { role: 'saas_owner' },
      query: { organizationId: 'not-an-organization' },
    })).toThrowError(expect.objectContaining({
      code: 'INVALID_ORGANIZATION_CONTEXT',
      statusCode: 400,
    }));
  });
});

describe('organization branding field policy', () => {
  it('classifies basic branding separately from premium domain changes', () => {
    expect(resolvePremiumDomainChanges({ branding: { logo_url: 'logo' }, currency: 'ARS' })).toEqual({
      requested: [],
      domain: undefined,
      customDomain: undefined,
    });
  });

  it('normalizes supported premium domain fields and supports clearing them', () => {
    expect(resolvePremiumDomainChanges({ custom_domain: 'Events.Example.COM' })).toEqual({
      requested: ['custom_domain'],
      domain: undefined,
      customDomain: 'events.example.com',
    });
    expect(resolvePremiumDomainChanges({ domain: '' })).toEqual({
      requested: ['domain'],
      domain: null,
      customDomain: undefined,
    });
  });

  it('rejects conflicting legacy and canonical domain fields', () => {
    expect(() => resolvePremiumDomainChanges({
      domain: 'one.example.com',
      custom_domain: 'two.example.com',
    })).toThrowError(expect.objectContaining({
      code: 'CONFLICTING_CUSTOM_DOMAIN_FIELDS',
      statusCode: 400,
    }));
  });
});
