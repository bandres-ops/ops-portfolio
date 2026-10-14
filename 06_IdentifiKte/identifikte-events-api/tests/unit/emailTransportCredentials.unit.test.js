import { describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { tenantStore } = require('../../src/middleware/tenantContext');
const { getTenantEmailConfig, isStagingEmailAllowed } = require('../../src/services/emailTransport');

describe('email transport credential enforcement', () => {
  it('allows a staging recipient only with explicit email enablement and allowlist membership', () => {
    expect(isStagingEmailAllowed({ email: 'Allowed@example.test', allowRealEmails: true, allowlist: 'allowed@example.test' })).toBe(true);
    expect(isStagingEmailAllowed({ email: 'other@example.test', allowRealEmails: true, allowlist: 'allowed@example.test' })).toBe(false);
    expect(isStagingEmailAllowed({ email: 'allowed@example.test', allowRealEmails: false, allowlist: 'allowed@example.test' })).toBe(false);
  });
  it('falls back to the platform sender when a plan without custom email has legacy credentials', async () => {
    vi.spyOn(db, 'query')
      .mockResolvedValueOnce({
      rows: [{
        email_settings: {
          provider: 'smtp',
          credentials: { user: 'mailer@example.test', pass: 'legacy-secret' },
          domain_verification: { status: 'verified' },
        },
      }],
      })
      .mockResolvedValueOnce({
        rows: [{
          base_limits: { allows_custom_email_sender: false },
          base_plan_code: 'pro',
          subscription_limits: null,
          subscription_plan_code: null,
          event_limits: null,
          event_plan_code: null,
          organization_overrides: null,
        }],
      });

    await expect(tenantStore.run(
      { organizationId: 'org-email-test', scope: 'tenant' },
      () => getTenantEmailConfig('org-email-test')
    )).resolves.toBeNull();
  });
});
