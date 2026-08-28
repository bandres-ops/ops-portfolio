import { describe, expect, it, vi } from 'vitest';

const { encrypt } = require('../../src/services/cryptoService');
const db = require('../../src/config/database');
const { tenantStore } = require('../../src/middleware/tenantContext');
const { getSettings, updateSettings } = require('../../src/controllers/organizationEmailController');

const runWithTenant = (callback) => tenantStore.run(
  { organizationId: 'org-email-test', scope: 'tenant' },
  callback
);

const response = () => ({ json: vi.fn() });

describe('organization email settings', () => {
  it('decrypts encrypted credentials and returns only sanitized flags', async () => {
    const encrypted = encrypt(JSON.stringify({
      host: 'smtp.test.invalid',
      port: 587,
      user: 'mailer@test.invalid',
      pass: 'test-only-password',
    }));
    vi.spyOn(db, 'query').mockResolvedValueOnce({ rows: [{ email_settings: { credentials: { encrypted } } }] });
    const res = response();
    const next = vi.fn();

    await runWithTenant(() => getSettings({}, res, next));

    expect(next).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: {
        credentials: {
          storage_status: 'ENCRYPTED_V1',
          configured: true,
          migration_required: false,
          host: 'smtp.test.invalid',
          port: 587,
          user: 'mailer@test.invalid',
          has_pass: true,
          has_api_key: false,
        },
      },
    });
    expect(JSON.stringify(res.json.mock.calls[0])).not.toContain('test-only-password');
  });

  it('keeps malformed encrypted credentials sanitized without leaking their contents', async () => {
    vi.spyOn(db, 'query').mockResolvedValueOnce({ rows: [{ email_settings: { credentials: { encrypted: 'invalid-ciphertext' } } }] });
    const res = response();
    const next = vi.fn();

    await runWithTenant(() => getSettings({}, res, next));

    expect(next).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: {
        credentials: {
          storage_status: 'INVALID',
          configured: false,
          migration_required: false,
          host: undefined,
          port: undefined,
          user: undefined,
          has_pass: false,
          has_api_key: false,
        },
      },
    });
    expect(JSON.stringify(res.json.mock.calls[0])).not.toContain('invalid-ciphertext');
  });

  it('rejects SMTP as a custom sender provider', async () => {
    vi.clearAllMocks();
    const res = response();
    const next = vi.fn();

    await runWithTenant(() => updateSettings({ body: { provider: 'smtp', from_name: 'Test', from_email: 'events@example.com' } }, res, next));

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'EMAIL_PROVIDER_UNSUPPORTED' }));
    expect(res.json).not.toHaveBeenCalled();
  });
});
