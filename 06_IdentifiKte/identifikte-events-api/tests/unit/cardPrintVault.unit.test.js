import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const vault = require('../../src/services/cardPrintVault.js');
const ENV = { CARD_PRINT_VAULT_KEY: Buffer.from(Array.from({ length: 32 }, (_, index) => index + 1)).toString('base64') };
const IDs = { organizationId: '00000000-0000-4000-8000-000000000001', jobId: '00000000-0000-4000-8000-000000000002', itemId: '00000000-0000-4000-8000-000000000003', credentialId: '00000000-0000-4000-8000-000000000004' };

describe('temporary card print vault', () => {
  it('encrypts payload with AES-256-GCM and binds it to tenant, job, item and credential', () => {
    const payload = `identifikte:idk:p1:${'a'.repeat(64)}`;
    const envelope = vault.encryptPayload({ payload, ...IDs, env: ENV });
    expect(vault.decryptPayload({ envelope, ...IDs, env: ENV })).toBe(payload);
    expect(Buffer.concat([envelope.nonce, envelope.ciphertext, envelope.auth_tag]).includes(Buffer.from(payload))).toBe(false);
    expect(() => vault.decryptPayload({ envelope, ...IDs, credentialId: '00000000-0000-4000-8000-000000000009', env: ENV })).toThrow(/material temporal/);
    expect(() => vault.decryptPayload({ envelope, ...IDs, organizationId: '00000000-0000-4000-8000-000000000009', env: ENV })).toThrow(/material temporal/);
    expect(() => vault.decryptPayload({ envelope, ...IDs, jobId: '00000000-0000-4000-8000-000000000009', env: ENV })).toThrow(/material temporal/);
    expect(() => vault.decryptPayload({ envelope, ...IDs, itemId: '00000000-0000-4000-8000-000000000009', env: ENV })).toThrow(/material temporal/);
  });

  it.each(['nonce', 'ciphertext', 'auth_tag'])('rejects tampering in %s', (field) => {
    const envelope = vault.encryptPayload({ payload: 'idk:p1:sample', ...IDs, env: ENV });
    const changed = { ...envelope, [field]: Buffer.from(envelope[field]) };
    changed[field][0] ^= 1;
    expect(() => vault.decryptPayload({ envelope: changed, ...IDs, env: ENV })).toThrow(/material temporal/);
  });

  it('rejects missing or wrongly sized dedicated keys without revealing key material', () => {
    expect(() => vault.keyFromEnvironment({})).toThrow(/vault de impresión/);
    expect(() => vault.keyFromEnvironment({ CARD_PRINT_VAULT_KEY: Buffer.alloc(16).toString('base64') })).toThrow(/vault de impresión/);
    expect(() => vault.keyFromEnvironment({ CARD_PRINT_VAULT_KEY: Buffer.alloc(32, 0x4d).toString('base64') })).toThrow(/vault de impresión/);
  });
});
