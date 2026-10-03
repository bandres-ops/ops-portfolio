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
    const firstCiphertextCharacter = envelope.ciphertext[0];
    envelope.ciphertext = `${firstCiphertextCharacter === 'A' ? 'B' : 'A'}${envelope.ciphertext.slice(1)}`;
    expect(() => crypto.decryptCredentialPayload({ ...context, envelope })).toThrowError(/reconectada/i);
    process.env.CONNECTOR_CREDENTIALS_ENCRYPTION_KEY = 'weak-key';
    expect(() => crypto.encryptCredentialPayload({ ...context, payload: { apiKey: 'secret' } })).toThrowError(/32 bytes/i);
  });

  it('uses a fresh cryptographic IV for repeated encryption', () => {
    const context = { organizationId: 'org-a', connectorInstallationId: 'installation-a', authType: 'API_TOKEN' };
    const first = crypto.encryptCredentialPayload({ ...context, payload: { accessToken: 'same-secret' } });
    const second = crypto.encryptCredentialPayload({ ...context, payload: { accessToken: 'same-secret' } });
    expect(first.iv).not.toBe(second.iv);
    expect(first.ciphertext).not.toBe(second.ciphertext);
    expect(crypto.decryptCredentialPayload({ ...context, envelope: first })).toEqual({ accessToken: 'same-secret' });
    expect(crypto.decryptCredentialPayload({ ...context, envelope: second })).toEqual({ accessToken: 'same-secret' });
  });

  it.each([
    ['authentication tag', (envelope) => ({ ...envelope, authTag: `${envelope.authTag[0] === 'A' ? 'B' : 'A'}${envelope.authTag.slice(1)}` })],
    ['IV', (envelope) => ({ ...envelope, iv: `${envelope.iv[0] === 'A' ? 'B' : 'A'}${envelope.iv.slice(1)}` })],
  ])('rejects tampered %s', (_label, mutate) => {
    const context = { organizationId: 'org-a', connectorInstallationId: 'installation-a', authType: 'OAUTH2' };
    const envelope = crypto.encryptCredentialPayload({ ...context, payload: { refreshToken: 'refresh-secret' } });
    expect(() => crypto.decryptCredentialPayload({ ...context, envelope: mutate(envelope) })).toThrowError(/reconectada/i);
  });

  it('rejects wrong keys, malformed envelopes and unknown versions safely', () => {
    const context = { organizationId: 'org-a', connectorInstallationId: 'installation-a', authType: 'API_TOKEN' };
    const envelope = crypto.encryptCredentialPayload({ ...context, payload: { token: 'secret' } });
    process.env.CONNECTOR_CREDENTIALS_ENCRYPTION_KEY = '22'.repeat(32);
    expect(() => crypto.decryptCredentialPayload({ ...context, envelope })).toThrowError(/reconectada/i);
    process.env.CONNECTOR_CREDENTIALS_ENCRYPTION_KEY = TEST_ENCRYPTION_KEY;
    expect(() => crypto.decryptCredentialPayload({ ...context, envelope: { ...envelope, version: 'v99' } })).toThrowError(/reconectada/i);
    expect(() => crypto.decryptCredentialPayload({ ...context, envelope: { ...envelope, ciphertext: 'not-base64-envelope' } })).toThrowError(/reconectada/i);
    expect(() => crypto.decryptCredentialPayload({ ...context, envelope: null })).toThrowError(/reconectada/i);
  });

  it.each([
    ['organization', { organizationId: 'org-b' }],
    ['connector installation', { connectorInstallationId: 'installation-b' }],
    ['credential type', { authType: 'API_KEY' }],
  ])('rejects an incorrect AAD %s binding', (_label, override) => {
    const context = { organizationId: 'org-a', connectorInstallationId: 'installation-a', authType: 'API_TOKEN' };
    const envelope = crypto.encryptCredentialPayload({ ...context, payload: { token: 'secret' } });
    expect(() => crypto.decryptCredentialPayload({ ...context, ...override, envelope })).toThrowError(/reconectada/i);
  });

  it('fails closed when the encryption key is missing', () => {
    const context = { organizationId: 'org-a', connectorInstallationId: 'installation-a', authType: 'API_TOKEN' };
    delete process.env.CONNECTOR_CREDENTIALS_ENCRYPTION_KEY;
    expect(() => crypto.encryptCredentialPayload({ ...context, payload: { token: 'secret' } })).toThrowError(/no está disponible/i);
    process.env.CONNECTOR_CREDENTIALS_ENCRYPTION_KEY = TEST_ENCRYPTION_KEY;
  });
});
