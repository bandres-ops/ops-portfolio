const crypto = require('node:crypto');
const dns = require('node:dns').promises;
const net = require('node:net');
const { domainToASCII } = require('node:url');
const { encrypt, decrypt } = require('./cryptoService');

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

module.exports = {
  CUSTOM_DOMAIN_STATUS,
  DNS_LOOKUP_TIMEOUT_MS,
  normalizeCustomDomain,
  verificationRecordFor,
  createVerificationChallenge,
  getVerificationDetails,
  resolveTxtWithTimeout,
  verifyDnsChallenge,
};
