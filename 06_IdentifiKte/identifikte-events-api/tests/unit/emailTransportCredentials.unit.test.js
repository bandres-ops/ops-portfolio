import { describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { tenantStore } = require('../../src/middleware/tenantContext');
const { getTenantEmailConfig } = require('../../src/services/emailTransport');

describe('email transport credential enforcement', () => {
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
