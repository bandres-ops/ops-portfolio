import { beforeEach, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { encrypt, decrypt } = require('../../src/services/cryptoService');
const { migrateEmailPayload, migrateSystemSetting } = require('../../src/services/persistedCredentialMigrationService');

describe('persisted credential migration transformations', () => {
  beforeEach(() => {
    process.env.PERSISTED_CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 21).toString('base64');
    process.env.PERSISTED_CREDENTIALS_KEY_VERSION = 'migration-v1';
    delete process.env.PERSISTED_CREDENTIALS_PREVIOUS_KEYS;
  });

  it('encrypts legacy plaintext global email credentials without changing unrelated settings', () => {
    const source = { enabled: true, provider: 'smtp', credentials: { user: 'mailer', pass: 'secret' } };
    const result = migrateSystemSetting('global_email', source);
    expect(result.changed).toBe(true);
    expect(result.value.credentials).toEqual({ encrypted: expect.stringMatching(/^idkenc:/) });
    expect(JSON.parse(decrypt(result.value.credentials.encrypted))).toEqual({ user: 'mailer', pass: 'secret' });
    expect(source.credentials).toEqual({ user: 'mailer', pass: 'secret' });
  });

  it('leaves current global email credentials unchanged on repeated runs', () => {
    const current = encrypt(JSON.stringify({ user: 'mailer', pass: 'secret' }));
    const source = { enabled: true, credentials: { encrypted: current } };
    expect(migrateSystemSetting('global_email', source))
      .toEqual({ value: source, changed: false });
  });
  it('migrates only known encrypted fields in queued email payloads', () => {
    process.env.PERSISTED_CREDENTIALS_KEY_VERSION = 'migration-v2';
    process.env.PERSISTED_CREDENTIALS_PREVIOUS_KEYS = JSON.stringify({ 'migration-v1': Buffer.alloc(32, 21).toString('base64') });
    process.env.PERSISTED_CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 22).toString('base64');
    const old = createRequire(import.meta.url)('../../src/services/cryptoService').createCredentialCrypto({
      encryptionKey: Buffer.alloc(32, 21).toString('base64'), keyVersion: 'migration-v1',
    });
    const result = migrateEmailPayload({ encryptedToken: old.encrypt('token'), publicLabel: 'unchanged' });
    expect(result.changed).toBe(true);
    expect(decrypt(result.value.encryptedToken)).toBe('token');
    expect(result.value.publicLabel).toBe('unchanged');
  });

  it('leaves current ciphertext unchanged for an idempotent rerun', () => {
    const current = encrypt('token');
    expect(migrateEmailPayload({ encryptedToken: current })).toEqual({ value: { encryptedToken: current }, changed: false });
  });
});
