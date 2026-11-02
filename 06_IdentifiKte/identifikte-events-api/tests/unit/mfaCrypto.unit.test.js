import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
const { createMfaCrypto } = require('../../src/services/mfaCryptoService');
const key = (byte) => Buffer.alloc(32, byte).toString('base64');

describe('versioned MFA encryption', () => {
  it('keeps factors readable after rotating the current key', () => {
    const first = createMfaCrypto({ encryptionKey: key(1), keyVersion: 'v1' });
    const ciphertext = first.encrypt('SYNTHETIC-TOTP-SECRET');
    const rotated = createMfaCrypto({ encryptionKey: key(2), keyVersion: 'v2', previousKeys: { v1: key(1) } });
    expect(rotated.decrypt(ciphertext)).toBe('SYNTHETIC-TOTP-SECRET');
    expect(rotated.decrypt(rotated.reencrypt(ciphertext))).toBe('SYNTHETIC-TOTP-SECRET');
    expect(rotated.needsMigration(ciphertext)).toBe(true);
  });

  it('migrates the old unversioned AES-GCM format with the legacy key', () => {
    const legacy = 'legacy-key-material-exactly-32-bytes-long';
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(legacy).subarray(0, 32), iv);
    const encrypted = cipher.update('LEGACY-TOTP', 'utf8', 'hex') + cipher.final('hex');
    const value = `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted}`;
    const current = createMfaCrypto({ encryptionKey: key(3), keyVersion: 'v2', legacyKey: legacy });
    expect(current.decrypt(value)).toBe('LEGACY-TOTP');
    expect(current.decrypt(current.reencrypt(value))).toBe('LEGACY-TOTP');
  });

  it('fails in a controlled way when a historical key is unavailable or wrong', () => {
    const old = createMfaCrypto({ encryptionKey: key(4), keyVersion: 'v1' }).encrypt('SECRET');
    expect(() => createMfaCrypto({ encryptionKey: key(5), keyVersion: 'v2' }).decrypt(old)).toThrow(/desencriptar/);
    expect(() => createMfaCrypto({ encryptionKey: key(5), keyVersion: 'v2', previousKeys: { v1: key(6) } }).decrypt(old)).toThrow(/desencriptar/);
  });
});
