import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { encrypt, decryptIfEncrypted } = require('../../src/services/cryptoService.js');

describe('OAuth credential encryption compatibility', () => {
  it('decrypts newly encrypted provider tokens', () => {
    expect(decryptIfEncrypted(encrypt('APP_USR-example-token'))).toBe('APP_USR-example-token');
  });

  it('continues to read legacy plaintext values so existing connected accounts keep working', () => {
    expect(decryptIfEncrypted('APP_USR-legacy-token')).toBe('APP_USR-legacy-token');
    expect(decryptIfEncrypted(null)).toBe(null);
  });
});
