import { afterAll, beforeEach, describe, expect, it } from 'vitest';

const TEST_ENCRYPTION_KEY = '11'.repeat(32);
const TEST_KEY_VERSION = 'v1';
const previousEncryptionKey = process.env.CONNECTOR_CREDENTIALS_ENCRYPTION_KEY;
const previousKeyVersion = process.env.CONNECTOR_CREDENTIALS_KEY_VERSION;
process.env.CONNECTOR_CREDENTIALS_ENCRYPTION_KEY = TEST_ENCRYPTION_KEY;
process.env.CONNECTOR_CREDENTIALS_KEY_VERSION = TEST_KEY_VERSION;
const crypto = await import('../../src/services/connectorCredentialCrypto.js');

afterAll(() => {
  if (previousEncryptionKey === undefined) delete process.env.CONNECTOR_CREDENTIALS_ENCRYPTION_KEY;
  else process.env.CONNECTOR_CREDENTIALS_ENCRYPTION_KEY = previousEncryptionKey;
  if (previousKeyVersion === undefined) delete process.env.CONNECTOR_CREDENTIALS_KEY_VERSION;
  else process.env.CONNECTOR_CREDENTIALS_KEY_VERSION = previousKeyVersion;
});

describe('connector credential authenticated encryption', () => {
  beforeEach(() => {
    process.env.CONNECTOR_CREDENTIALS_ENCRYPTION_KEY = TEST_ENCRYPTION_KEY;
    process.env.CONNECTOR_CREDENTIALS_KEY_VERSION = TEST_KEY_VERSION;
  });

  it('encrypts and decrypts with versioned AES-GCM and bound AAD', () => {
    const context = { organizationId: 'org-a', connectorInstallationId: 'installation-a', authType: 'API_TOKEN' };
    const envelope = crypto.encryptCredentialPayload({ ...context, payload: { accessToken: 'token-value' } });
    expect(envelope).toMatchObject({ version: 'v1', algorithm: 'aes-256-gcm', keyVersion: 'v1' });
    expect(JSON.stringify(envelope)).not.toContain('token-value');
    expect(crypto.decryptCredentialPayload({ ...context, envelope })).toEqual({ accessToken: 'token-value' });
    expect(() => crypto.decryptCredentialPayload({ ...context, organizationId: 'org-b', envelope })).toThrowError(/reconectada/i);
  });

  it('rejects tampered ciphertext and invalid key material', () => {
    const context = { organizationId: 'org-a', connectorInstallationId: 'installation-a', authType: 'API_KEY' };
    const envelope = crypto.encryptCredentialPayload({ ...context, payload: { apiKey: 'secret' } });
    envelope.ciphertext = `${envelope.ciphertext.slice(0, -1)}A`;
    expect(() => crypto.decryptCredentialPayload({ ...context, envelope })).toThrowError(/reconectada/i);
    process.env.CONNECTOR_CREDENTIALS_ENCRYPTION_KEY = 'weak-key';
    expect(() => crypto.encryptCredentialPayload({ ...context, payload: { apiKey: 'secret' } })).toThrowError(/32 bytes/i);
  });
});
