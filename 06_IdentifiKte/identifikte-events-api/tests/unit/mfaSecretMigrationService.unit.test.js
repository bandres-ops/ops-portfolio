import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

describe('MFA secret migration', () => {
  it('is dry-run safe, migrates through the caller transaction, and is idempotent', async () => {
    process.env.MFA_ENCRYPTION_KEY = Buffer.alloc(32, 8).toString('base64');
    process.env.MFA_ENCRYPTION_KEY_VERSION = 'v2';
    process.env.MFA_ENCRYPTION_PREVIOUS_KEYS = JSON.stringify({ v1: Buffer.alloc(32, 7).toString('base64') });
    const { createMfaCrypto, decryptData } = require('../../src/services/mfaCryptoService');
    const old = createMfaCrypto({ encryptionKey: Buffer.alloc(32, 7).toString('base64'), keyVersion: 'v1' }).encrypt('TOTP-SECRET');
    const rows = [{ id: 'a', mfa_secret: old }];
    const queries = [];
    const client = { query: async (sql, params) => {
      queries.push([sql, params]);
      if (sql.startsWith('UPDATE')) rows[0].mfa_secret = params[0];
      return { rows };
    } };
    const { migrateMfaSecrets } = require('../../src/services/mfaSecretMigrationService');
    expect(await migrateMfaSecrets(client)).toEqual({ candidates: 1, migrated: 1, alreadyCurrent: 0 });
    expect(queries).toHaveLength(1);
    expect(rows[0].mfa_secret).toBe(old);
    expect(await migrateMfaSecrets(client, { apply: true })).toEqual({ candidates: 1, migrated: 1, alreadyCurrent: 0 });
    expect(decryptData(rows[0].mfa_secret)).toBe('TOTP-SECRET');
    expect(await migrateMfaSecrets(client, { apply: true })).toEqual({ candidates: 1, migrated: 0, alreadyCurrent: 1 });
  });
});
