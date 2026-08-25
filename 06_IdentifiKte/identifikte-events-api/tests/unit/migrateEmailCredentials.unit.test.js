import { describe, expect, it, vi } from 'vitest';

const {
  CREDENTIAL_STORAGE_STATUS,
} = require('../../src/services/emailCredentialStorage');
const {
  summarize,
  migrateRow,
} = require('../../scripts/migrate-email-credentials');

describe('email credential migration', () => {
  it('dry-run summary exposes statuses only', () => {
    const summary = summarize([
      { email_settings: { credentials: { encrypted: 'invalid' } } },
      { email_settings: { credentials: { user: 'u', pass: 'legacy-secret' } } },
    ]);

    expect(summary[CREDENTIAL_STORAGE_STATUS.INVALID]).toBe(1);
    expect(summary[CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT]).toBe(1);
    expect(JSON.stringify(summary)).not.toContain('legacy-secret');
  });

  it('migrates a legacy row once and never sends plaintext to SQL', async () => {
    const queries = [];
    const client = {
      query: vi.fn(async (sql, params) => {
        queries.push({ sql, params });
        return { rows: [] };
      }),
    };

    const result = await migrateRow({
      source: 'organization',
      id: 'org-1',
      emailSettings: { credentials: { user: 'u', pass: 'legacy-secret' } },
      client,
    });

    expect(result).toEqual({ migrated: true, status: CREDENTIAL_STORAGE_STATUS.ENCRYPTED });
    expect(queries).toHaveLength(1);
    expect(JSON.stringify(queries[0].params)).not.toContain('legacy-secret');
  });

  it('skips an already encrypted row without double-encrypting it', async () => {
    const client = { query: vi.fn() };
    const encrypted = require('../../src/services/emailCredentialStorage')
      .encryptCredentials({ user: 'u', pass: 'dummy-secret' });

    const result = await migrateRow({
      source: 'organization',
      id: 'org-1',
      emailSettings: { credentials: encrypted },
      client,
    });

    expect(result).toEqual({ migrated: false, status: CREDENTIAL_STORAGE_STATUS.ENCRYPTED });
    expect(client.query).not.toHaveBeenCalled();
  });
});
