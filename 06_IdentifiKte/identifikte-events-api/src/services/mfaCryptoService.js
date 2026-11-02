const crypto = require('node:crypto');

const ALGORITHM = 'aes-256-gcm';
const PREFIX = 'idkmfa';
const FORMAT_VERSION = 'v1';
const IV_BYTES = 12;

class MfaCryptoError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'MfaCryptoError';
    this.code = code;
    this.statusCode = 503;
  }
}

const parseKey = (raw, label) => {
  const value = String(raw || '').trim();
  let key;
  if (/^[0-9a-f]{64}$/i.test(value)) key = Buffer.from(value, 'hex');
  else if (/^[A-Za-z0-9+/]{43}=$|^[A-Za-z0-9+/]{42}==$/.test(value)) key = Buffer.from(value, 'base64');
  else if (Buffer.byteLength(value, 'utf8') >= 32) key = Buffer.from(value, 'utf8').subarray(0, 32);
  if (!key || key.length !== 32) throw new MfaCryptoError(`${label} debe contener al menos 32 bytes.`, 'MFA_KEY_INVALID');
  return key;
};

const parsePreviousKeys = (raw) => {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    throw new MfaCryptoError('MFA_ENCRYPTION_PREVIOUS_KEYS debe ser un objeto JSON.', 'MFA_KEYRING_INVALID');
  }
};

const isVersioned = (value) => String(value || '').startsWith(`${PREFIX}:`);
const isLegacy = (value) => /^[a-f0-9]{24}:[a-f0-9]{32}:[a-f0-9]+$/i.test(String(value || ''));
const aad = (version) => Buffer.from(`${PREFIX}:${FORMAT_VERSION}:${version}`, 'utf8');
const failure = (code = 'MFA_DECRYPTION_FAILED') => new MfaCryptoError('No se pudo desencriptar el factor MFA.', code);

const createMfaCrypto = ({ encryptionKey, keyVersion = 'v1', previousKeys = {}, legacyKey = null } = {}) => {
  const currentVersion = String(keyVersion || '').trim();
  if (!/^[A-Za-z0-9._-]{1,32}$/.test(currentVersion)) throw new MfaCryptoError('MFA_ENCRYPTION_KEY_VERSION es inválida.', 'MFA_KEY_VERSION_INVALID');
  const currentKey = () => parseKey(encryptionKey, 'MFA_ENCRYPTION_KEY');
  const versionKey = (version) => {
    if (version === currentVersion) return currentKey();
    if (!Object.prototype.hasOwnProperty.call(previousKeys, version)) throw failure('MFA_KEY_VERSION_UNAVAILABLE');
    return parseKey(previousKeys[version], `clave MFA histórica ${version}`);
  };

  const encrypt = (text) => {
    const iv = crypto.randomBytes(IV_BYTES);
    const cipher = crypto.createCipheriv(ALGORITHM, currentKey(), iv);
    cipher.setAAD(aad(currentVersion));
    const ciphertext = Buffer.concat([cipher.update(String(text), 'utf8'), cipher.final()]);
    return [PREFIX, FORMAT_VERSION, currentVersion, iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ciphertext.toString('base64url')].join(':');
  };

  const decrypt = (value) => {
    if (isLegacy(value)) {
      try {
        const [iv, tag, ciphertext] = String(value).split(':');
        const decipher = crypto.createDecipheriv(ALGORITHM, parseKey(legacyKey || encryptionKey, 'MFA_ENCRYPTION_LEGACY_KEY'), Buffer.from(iv, 'hex'));
        decipher.setAuthTag(Buffer.from(tag, 'hex'));
        return decipher.update(ciphertext, 'hex', 'utf8') + decipher.final('utf8');
      } catch (error) {
        if (error instanceof MfaCryptoError) throw error;
        throw failure('MFA_LEGACY_DECRYPTION_FAILED');
      }
    }
    const parts = String(value || '').split(':');
    if (parts.length !== 6 || parts[0] !== PREFIX || parts[1] !== FORMAT_VERSION) throw failure('MFA_CIPHERTEXT_INVALID');
    const [, , version, ivValue, tagValue, ciphertextValue] = parts;
    try {
      const iv = Buffer.from(ivValue, 'base64url');
      const tag = Buffer.from(tagValue, 'base64url');
      const ciphertext = Buffer.from(ciphertextValue, 'base64url');
      if (iv.length !== IV_BYTES || tag.length !== 16 || !ciphertext.length) throw new Error();
      const decipher = crypto.createDecipheriv(ALGORITHM, versionKey(version), iv);
      decipher.setAAD(aad(version));
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    } catch (error) {
      if (error instanceof MfaCryptoError) throw error;
      throw failure();
    }
  };
  const needsMigration = (value) => isLegacy(value) || (isVersioned(value) && String(value).split(':')[2] !== currentVersion);
  const reencrypt = (value) => (needsMigration(value) ? encrypt(decrypt(value)) : value);
  return { encrypt, decrypt, needsMigration, reencrypt };
};

const runtime = () => createMfaCrypto({
  encryptionKey: process.env.MFA_ENCRYPTION_KEY,
  keyVersion: process.env.MFA_ENCRYPTION_KEY_VERSION || 'v1',
  previousKeys: parsePreviousKeys(process.env.MFA_ENCRYPTION_PREVIOUS_KEYS),
  legacyKey: process.env.MFA_ENCRYPTION_LEGACY_KEY || null,
});

module.exports = {
  MfaCryptoError, createMfaCrypto, isLegacy, isVersioned, parsePreviousKeys,
  encryptData: (value) => runtime().encrypt(value),
  decryptData: (value) => runtime().decrypt(value),
  needsMigration: (value) => runtime().needsMigration(value),
  reencrypt: (value) => runtime().reencrypt(value),
};
