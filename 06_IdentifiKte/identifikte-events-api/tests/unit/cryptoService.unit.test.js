import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { encrypt, decryptIfEncrypted, createCredentialCrypto } = require('../../src/services/cryptoService.js');

const key = Buffer.alloc(32, 11).toString('base64');
const otherKey = Buffer.alloc(32, 12).toString('base64');
const legacyEncrypt = (text, jwtSecret) => {
  const iv = crypto.randomBytes(16);
  const derived = crypto.createHash('sha256').update(jwtSecret).digest();
  const cipher = crypto.createCipheriv('aes-256-gcm', derived, iv);
  const ciphertext = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${ciphertext.toString('hex')}`;
};

describe('OAuth credential encryption compatibility', () => {
  it('decrypts newly encrypted provider tokens', () => {
    expect(decryptIfEncrypted(encrypt('APP_USR-example-token'))).toBe('APP_USR-example-token');
  });

  it('continues to read legacy plaintext values so existing connected accounts keep working', () => {
    expect(decryptIfEncrypted('APP_USR-legacy-token')).toBe('APP_USR-legacy-token');
    expect(decryptIfEncrypted(null)).toBe(null);
  });

  it('keeps credentials readable when JWT_SECRET rotates', () => {
    const beforeJwtRotation = createCredentialCrypto({ encryptionKey: key, keyVersion: 'v1', legacyJwtSecret: 'old-jwt' });
    const afterJwtRotation = createCredentialCrypto({ encryptionKey: key, keyVersion: 'v1', legacyJwtSecret: 'new-jwt' });
    const ciphertext = beforeJwtRotation.encrypt('credential-value');

    expect(afterJwtRotation.decrypt(ciphertext)).toBe('credential-value');
    expect(ciphertext).toMatch(/^idkenc:v1:v1:/);
  });

  it('reads the former JWT-derived format and re-encrypts it with the independent key', () => {
    const legacyJwt = 'historical-jwt-secret';
    const service = createCredentialCrypto({ encryptionKey: key, keyVersion: 'v2', legacyJwtSecret: legacyJwt });
    const legacy = legacyEncrypt('legacy-credential', legacyJwt);
    const migrated = service.reencrypt(legacy);

    expect(service.decrypt(legacy)).toBe('legacy-credential');
    expect(migrated).toMatch(/^idkenc:v1:v2:/);
    expect(service.decrypt(migrated)).toBe('legacy-credential');
  });

  it('fails with controlled codes for a wrong key or unavailable legacy key', () => {
    const writer = createCredentialCrypto({ encryptionKey: key, keyVersion: 'v1' });
    const wrongReader = createCredentialCrypto({ encryptionKey: otherKey, keyVersion: 'v1' });
    let wrongKeyError;
    try { wrongReader.decrypt(writer.encrypt('secret')); } catch (error) { wrongKeyError = error; }
    expect(wrongKeyError).toMatchObject({ code: 'CREDENTIAL_DECRYPTION_FAILED' });

    const legacy = legacyEncrypt('legacy-secret', 'old-jwt');
    let legacyKeyError;
    try { writer.decrypt(legacy); } catch (error) { legacyKeyError = error; }
    expect(legacyKeyError).toMatchObject({ code: 'LEGACY_CREDENTIAL_KEY_MISSING' });
  });

  it('requires an explicit encryption key instead of generating an ephemeral fallback', () => {
    const service = createCredentialCrypto({ keyVersion: 'v1' });
    let missingKeyError;
    try { service.encrypt('secret'); } catch (error) { missingKeyError = error; }
    expect(missingKeyError).toMatchObject({ code: 'CREDENTIAL_ENCRYPTION_KEY_MISSING' });
  });

  it('uses the explicit keyring to complete an independent key rotation', () => {
    const oldService = createCredentialCrypto({ encryptionKey: key, keyVersion: 'v1' });
    const rotated = createCredentialCrypto({ encryptionKey: otherKey, keyVersion: 'v2', previousKeys: { v1: key } });
    const oldCiphertext = oldService.encrypt('credential');
    const newCiphertext = rotated.reencrypt(oldCiphertext);
    expect(rotated.decrypt(newCiphertext)).toBe('credential');
    expect(newCiphertext).toMatch(/^idkenc:v1:v2:/);
  });
});
