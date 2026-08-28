import { afterEach, describe, expect, it, vi } from 'vitest';

const {
  createVerificationChallenge,
  normalizeCustomDomain,
  verificationRecordFor,
  verifyDnsChallenge,
  evaluateCustomDomainServing,
} = require('../../src/services/customDomainService');
const featureEntitlementService = require('../../src/services/billing/featureEntitlementService');

afterEach(() => vi.restoreAllMocks());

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

  it('requires technical activation, verification and current WHITE_LABEL entitlement', async () => {
    const domainRecord = {
      id: 'org-enterprise',
      custom_domain: 'events.example.com',
      custom_domain_status: 'ACTIVE',
      custom_domain_verified_at: '2026-08-28T12:00:00.000Z',
      status: 'active',
      deleted_at: null,
    };
    vi.spyOn(featureEntitlementService, 'hasFeature').mockResolvedValue(true);

    await expect(evaluateCustomDomainServing({ domainRecord })).resolves.toMatchObject({
      allowed: true,
      organizationId: 'org-enterprise',
    });
    expect(featureEntitlementService.hasFeature).toHaveBeenCalledWith(
      'org-enterprise', null, 'WHITE_LABEL', expect.anything()
    );
  });

  it('denies a technically active domain when WHITE_LABEL is false', async () => {
    vi.spyOn(featureEntitlementService, 'hasFeature').mockResolvedValue(false);
    await expect(evaluateCustomDomainServing({
      domainRecord: {
        id: 'org-pro', custom_domain: 'events.example.com', custom_domain_status: 'ACTIVE',
        custom_domain_verified_at: '2026-08-28T12:00:00.000Z', status: 'active', deleted_at: null,
      },
    })).resolves.toMatchObject({ allowed: false, reason: 'WHITE_LABEL_NOT_ENTITLED' });
  });
});
