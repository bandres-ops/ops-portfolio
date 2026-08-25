import { describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { tenantStore } = require('../../src/middleware/tenantContext');
const { getTenantEmailConfig } = require('../../src/services/emailTransport');

describe('email transport credential enforcement', () => {
  it('does not silently use legacy plaintext credentials', async () => {
    vi.spyOn(db, 'query').mockResolvedValueOnce({
      rows: [{
        email_settings: {
          provider: 'smtp',
          credentials: { user: 'mailer@example.test', pass: 'legacy-secret' },
          domain_verification: { status: 'verified' },
        },
      }],
    });

    await expect(tenantStore.run(
      { organizationId: 'org-email-test', scope: 'tenant' },
      () => getTenantEmailConfig('org-email-test')
    )).rejects.toMatchObject({ code: 'EMAIL_CREDENTIALS_MIGRATION_REQUIRED' });
  });
});
