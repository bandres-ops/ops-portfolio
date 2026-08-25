import { describe, it, expect, vi, beforeEach } from 'vitest';
import { normalizePlanCode, resolveEventBillingContext } from '../../src/services/billing/planResolutionService';
import { resolveLimits } from '../../src/services/billing/featureEntitlementService';
import { resolveLimitOrganizationId } from '../../src/middleware/checkLimits';
const db = require('../../src/config/database');

describe('ownership semantics', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('resolves event billing from the event tenant and binds event entitlements to it', async () => {
    vi.spyOn(db, 'query').mockResolvedValue({ rows: [{
      base_plan_code: 'standard',
      base_billing_mode: 'transactional',
      base_allows_free_events: false,
      base_limits: { marketplace_fee_percent: 8 },
    }] });

    await resolveEventBillingContext('event-a');
    const sql = db.query.mock.calls[0][0];

    expect(sql).toContain('e.organization_id = o.id');
    expect(sql).toContain('ent.organization_id = e.organization_id');
    expect(sql).not.toContain('admin_id = o');
    expect(sql).not.toContain('owner_id');
  });

  it('binds feature limits to the supplied organization and event organization', async () => {
    const executor = { query: vi.fn().mockResolvedValue({ rows: [{ limits: {} }] }) };
    await resolveLimits('org-a', 'event-a', executor);
    const sql = executor.query.mock.calls[0][0];

    expect(sql).toContain('e.id = $2 AND e.organization_id = o.id');
    expect(sql).toContain('entitlement.organization_id = e.organization_id');
  });

  it('uses tenant context rather than request body organization_id for limits', async () => {
    expect(resolveLimitOrganizationId({ scope: 'tenant', organizationId: 'org-a' }, 'org-b')).toBe('org-a');
    expect(resolveLimitOrganizationId({ scope: 'global' }, 'org-b')).toBe('org-b');
  });

  it('normalizes legacy Pro aliases to the canonical commercial code', () => {
    expect(normalizePlanCode('professional')).toBe('pro');
    expect(normalizePlanCode('legacy_pro')).toBe('pro');
    expect(normalizePlanCode('starter')).toBe('standard');
    expect(normalizePlanCode('business')).toBe('business');
  });
});
