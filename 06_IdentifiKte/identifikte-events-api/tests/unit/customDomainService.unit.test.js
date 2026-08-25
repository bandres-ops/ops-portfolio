import { describe, expect, it } from 'vitest';

const {
  createVerificationChallenge,
  normalizeCustomDomain,
  verificationRecordFor,
  verifyDnsChallenge,
} = require('../../src/services/customDomainService');

describe('custom domain verification', () => {
  it('normalizes public hostnames and rejects URL/IP/internal forms', () => {
    expect(normalizeCustomDomain(' Events.Example.com. ')).toBe('events.example.com');
    expect(() => normalizeCustomDomain('https://events.example.com')).toThrow();
    expect(() => normalizeCustomDomain('127.0.0.1')).toThrow();
    expect(() => normalizeCustomDomain('events.internal')).toThrow();
  });

  it('uses an encrypted random TXT challenge', () => {
    const first = createVerificationChallenge('events.example.com');
    const second = createVerificationChallenge('events.example.com');

    expect(first.token).toHaveLength(64);
    expect(first.encryptedToken).not.toBe(first.token);
    expect(first.token).not.toBe(second.token);
    expect(first.recordName).toBe(verificationRecordFor('events.example.com'));
    expect(first.recordValue).toBe(`identifikte-verification=${first.token}`);
  });

  it('verifies the expected TXT and rejects a wrong TXT', async () => {
    const challenge = createVerificationChallenge('events.example.com');
    const good = await verifyDnsChallenge({
      domain: 'events.example.com',
      encryptedToken: challenge.encryptedToken,
      resolveTxt: async (name) => [[challenge.recordValue]],
    });
    const bad = await verifyDnsChallenge({
      domain: 'events.example.com',
      encryptedToken: challenge.encryptedToken,
      resolveTxt: async () => [['identifikte-verification=wrong']],
    });

    expect(good).toMatchObject({ verified: true, reason: null });
    expect(bad).toMatchObject({ verified: false, reason: 'txt_mismatch' });
  });

  it('classifies DNS lookup failures without activating the domain', async () => {
    const challenge = createVerificationChallenge('events.example.com');
    const result = await verifyDnsChallenge({
      domain: 'events.example.com',
      encryptedToken: challenge.encryptedToken,
      resolveTxt: async () => {
        const error = new Error('NXDOMAIN');
        error.code = 'ENOTFOUND';
        throw error;
      },
    });

    expect(result).toMatchObject({ verified: false, reason: 'dns_unavailable' });
  });
});
