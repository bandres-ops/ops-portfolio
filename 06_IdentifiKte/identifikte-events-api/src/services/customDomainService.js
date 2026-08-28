const crypto = require('node:crypto');
const dns = require('node:dns').promises;
const net = require('node:net');
const { domainToASCII } = require('node:url');
const { encrypt, decrypt } = require('./cryptoService');
const db = require('../config/database');
const featureEntitlementService = require('./billing/featureEntitlementService');

const CUSTOM_DOMAIN_STATUS = Object.freeze({
  DISABLED: 'DISABLED',
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
  ACTIVE: 'ACTIVE',
  FAILED: 'FAILED',
});

const DNS_VERIFICATION_PREFIX = '_identifikte-verification';
const DNS_LOOKUP_TIMEOUT_MS = 5000;

const normalizeCustomDomain = (value) => {
  if (value === undefined) return undefined;
  const raw = String(value || '').trim().toLowerCase().replace(/\.$/, '');
  if (!raw) return null;

  const ascii = domainToASCII(raw).toLowerCase().replace(/\.$/, '');
  if (!ascii || ascii.length > 253 || net.isIP(ascii) || ascii.includes('://') || ascii.includes('/') || ascii.includes('?')) {
    throw new Error('INVALID_CUSTOM_DOMAIN');
  }
  if (ascii === 'localhost' || ascii.endsWith('.localhost') || ascii.endsWith('.local') || ascii.endsWith('.internal')) {
    throw new Error('INVALID_CUSTOM_DOMAIN');
  }

  const labels = ascii.split('.');
  if (labels.length < 2 || labels.some((label) => (
    !label || label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
  )) || !/^[a-z]{2,63}$/.test(labels.at(-1))) {
    throw new Error('INVALID_CUSTOM_DOMAIN');
  }
  return ascii;
};

const verificationRecordFor = (domain) => `_identifikte-verification.${domain}`;

const createVerificationChallenge = (domain) => {
  const token = crypto.randomBytes(32).toString('hex');
  return {
    token,
    encryptedToken: encrypt(token),
    recordName: verificationRecordFor(domain),
    recordValue: `identifikte-verification=${token}`,
  };
};

const getVerificationDetails = (domain, encryptedToken) => {
  if (!domain || !encryptedToken) return null;
  let token;
  try {
    token = decrypt(encryptedToken);
  } catch (_error) {
    return null;
  }
  return {
    type: 'dns_txt',
    recordName: verificationRecordFor(domain),
    recordValue: `identifikte-verification=${token}`,
  };
};

const resolveTxtWithTimeout = async (recordName, resolveTxt = dns.resolveTxt) => {
  let timeout;
  try {
    return await Promise.race([
      resolveTxt(recordName),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(Object.assign(new Error('DNS lookup timeout'), { code: 'DNS_TIMEOUT' })), DNS_LOOKUP_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
};

const verifyDnsChallenge = async ({ domain, encryptedToken, resolveTxt = dns.resolveTxt }) => {
  const expected = getVerificationDetails(domain, encryptedToken);
  if (!expected) return { verified: false, reason: 'challenge_unavailable' };

  try {
    const records = await resolveTxtWithTimeout(expected.recordName, resolveTxt);
    const values = records.flat().map((value) => String(value).trim());
    return {
      verified: values.includes(expected.recordValue),
      reason: values.includes(expected.recordValue) ? null : 'txt_mismatch',
    };
  } catch (error) {
    return { verified: false, reason: error.code === 'DNS_TIMEOUT' ? 'timeout' : 'dns_unavailable', error };
  }
};

/**
 * Serving eligibility is deliberately evaluated at request time. The domain
 * row describes technical ownership/configuration; WHITE_LABEL is the current
 * commercial permission to serve it and must never be cached with the domain
 * identity.
 */
const evaluateCustomDomainServing = async ({ domainRecord, client = db }) => {
  if (!domainRecord?.id || !domainRecord.custom_domain) {
    return { allowed: false, reason: 'DOMAIN_NOT_CONFIGURED' };
  }
  if (domainRecord.custom_domain_status !== CUSTOM_DOMAIN_STATUS.ACTIVE) {
    return { allowed: false, reason: 'DOMAIN_NOT_ACTIVE' };
  }
  if (!domainRecord.custom_domain_verified_at) {
    return { allowed: false, reason: 'DOMAIN_NOT_VERIFIED' };
  }
  if (domainRecord.deleted_at || (domainRecord.status && String(domainRecord.status).toLowerCase() !== 'active')) {
    return { allowed: false, reason: 'ORGANIZATION_UNAVAILABLE' };
  }

  let entitled;
  try {
    entitled = await featureEntitlementService.hasFeature(domainRecord.id, null, 'WHITE_LABEL', client);
  } catch (error) {
    error.code = error.code || 'CUSTOM_DOMAIN_ENTITLEMENT_UNAVAILABLE';
    throw error;
  }
  return entitled
    ? { allowed: true, organizationId: domainRecord.id }
    : { allowed: false, reason: 'WHITE_LABEL_NOT_ENTITLED' };
};

module.exports = {
  CUSTOM_DOMAIN_STATUS,
  DNS_LOOKUP_TIMEOUT_MS,
  normalizeCustomDomain,
  verificationRecordFor,
  createVerificationChallenge,
  getVerificationDetails,
  resolveTxtWithTimeout,
  verifyDnsChallenge,
  evaluateCustomDomainServing,
};
