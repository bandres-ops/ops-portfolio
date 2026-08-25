import { describe, expect, it } from 'vitest';

const {
  CREDENTIAL_STORAGE_STATUS,
  classifyCredentialStorage,
  decryptStoredCredentials,
  encryptCredentials,
  sanitizeCredentialMetadata,
} = require('../../src/services/emailCredentialStorage');

describe('email credential storage', () => {
  it('stores and reads new credentials only through encrypted representation', () => {
    const stored = encryptCredentials({ user: 'mailer@example.test', pass: 'dummy-secret' });

    expect(stored).not.toHaveProperty('pass');
    expect(classifyCredentialStorage(stored)).toBe(CREDENTIAL_STORAGE_STATUS.ENCRYPTED);
    expect(decryptStoredCredentials(stored)).toEqual({ user: 'mailer@example.test', pass: 'dummy-secret' });
    expect(JSON.stringify(stored)).not.toContain('dummy-secret');
  });

  it('detects legacy plaintext without using it as runtime credentials', () => {
    const legacy = { user: 'mailer@example.test', pass: 'legacy-secret' };

    expect(classifyCredentialStorage(legacy)).toBe(CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT);
    expect(() => decryptStoredCredentials(legacy)).toThrow(/migration/i);
    expect(sanitizeCredentialMetadata(legacy)).toMatchObject({
      storage_status: CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT,
      migration_required: true,
      configured: true,
    });
    expect(JSON.stringify(sanitizeCredentialMetadata(legacy))).not.toContain('legacy-secret');
  });

  it('does not treat malformed or undecryptable ciphertext as plaintext', () => {
    const malformed = { encrypted: 'not-a-ciphertext' };

    expect(classifyCredentialStorage(malformed)).toBe(CREDENTIAL_STORAGE_STATUS.INVALID);
    expect(() => decryptStoredCredentials(malformed)).toThrow(/invalid/i);
  });
});
