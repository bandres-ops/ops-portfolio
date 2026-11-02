const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const FORMAT_PREFIX = 'idkenc';
const FORMAT_VERSION = 'v1';
const IV_BYTES = 12;

class CredentialCryptoError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'CredentialCryptoError';
    this.code = code;
    this.statusCode = 503;
  }
}

const parseKey = (raw, label) => {
  if (!raw) throw new CredentialCryptoError(`${label} no está configurada.`, 'CREDENTIAL_ENCRYPTION_KEY_MISSING');
  const value = String(raw).trim();
  let key = null;
  if (/^[0-9a-f]{64}$/i.test(value)) key = Buffer.from(value, 'hex');
  else if (/^[A-Za-z0-9+/]{43}=$|^[A-Za-z0-9+/]{42}==$/i.test(value)) key = Buffer.from(value, 'base64');
  if (!key || key.length !== 32) {
    throw new CredentialCryptoError(`${label} debe contener exactamente 32 bytes en hex o base64.`, 'CREDENTIAL_ENCRYPTION_KEY_INVALID');
  }
  return key;
};

const parsePreviousKeys = (raw) => {
  if (!raw) return {};
  let parsed;
  try { parsed = JSON.parse(raw); } catch (_error) {
    throw new CredentialCryptoError('PERSISTED_CREDENTIALS_PREVIOUS_KEYS debe ser un objeto JSON.', 'CREDENTIAL_KEYRING_INVALID');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new CredentialCryptoError('PERSISTED_CREDENTIALS_PREVIOUS_KEYS debe ser un objeto JSON.', 'CREDENTIAL_KEYRING_INVALID');
  }
  return parsed;
};

const aadFor = (keyVersion) => Buffer.from(`${FORMAT_PREFIX}:${FORMAT_VERSION}:${keyVersion}`, 'utf8');
const isVersionedCiphertext = (value) => String(value || '').startsWith(`${FORMAT_PREFIX}:`);
const isLegacyCiphertext = (value) => /^[a-f0-9]{32}:[a-f0-9]{32}:[a-f0-9]+$/i.test(String(value || ''));
const isEncrypted = (value) => isVersionedCiphertext(value) || isLegacyCiphertext(value);
const controlledFailure = (code = 'CREDENTIAL_DECRYPTION_FAILED') => new CredentialCryptoError('No se pudo desencriptar la credencial persistida.', code);

const createCredentialCrypto = ({ encryptionKey, keyVersion = 'v1', previousKeys = {}, legacyJwtSecret = null } = {}) => {
  const normalizedVersion = String(keyVersion || '').trim();
  if (!/^[A-Za-z0-9._-]{1,32}$/.test(normalizedVersion)) {
    throw new CredentialCryptoError('PERSISTED_CREDENTIALS_KEY_VERSION es inválida.', 'CREDENTIAL_KEY_VERSION_INVALID');
  }
  const getCurrentKey = () => parseKey(encryptionKey, 'PERSISTED_CREDENTIALS_ENCRYPTION_KEY');
  const getKeyForVersion = (version) => {
    if (version === normalizedVersion) return getCurrentKey();
    if (!Object.prototype.hasOwnProperty.call(previousKeys, version)) throw controlledFailure('CREDENTIAL_KEY_VERSION_UNAVAILABLE');
    return parseKey(previousKeys[version], `clave histórica ${version}`);
  };

  const encrypt = (text) => {
    if (!text) return text;
    const iv = crypto.randomBytes(IV_BYTES);
    const cipher = crypto.createCipheriv(ALGORITHM, getCurrentKey(), iv);
    cipher.setAAD(aadFor(normalizedVersion));
    const ciphertext = Buffer.concat([cipher.update(String(text), 'utf8'), cipher.final()]);
    return [FORMAT_PREFIX, FORMAT_VERSION, normalizedVersion, iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ciphertext.toString('base64url')].join(':');
  };

  const decryptVersioned = (value) => {
    const parts = String(value).split(':');
    if (parts.length !== 6 || parts[0] !== FORMAT_PREFIX || parts[1] !== FORMAT_VERSION) throw controlledFailure('CREDENTIAL_CIPHERTEXT_INVALID');
    const [, , version, ivEncoded, tagEncoded, ciphertextEncoded] = parts;
    try {
      const iv = Buffer.from(ivEncoded, 'base64url');
      const tag = Buffer.from(tagEncoded, 'base64url');
      const ciphertext = Buffer.from(ciphertextEncoded, 'base64url');
      if (iv.length !== IV_BYTES || tag.length !== 16 || ciphertext.length === 0) throw new Error('invalid envelope');
      const decipher = crypto.createDecipheriv(ALGORITHM, getKeyForVersion(version), iv);
      decipher.setAAD(aadFor(version));
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    } catch (error) {
      if (error instanceof CredentialCryptoError) throw error;
      throw controlledFailure();
    }
  };

  const decryptLegacy = (value) => {
    if (!legacyJwtSecret) {
      throw new CredentialCryptoError('La clave JWT histórica es necesaria para migrar esta credencial.', 'LEGACY_CREDENTIAL_KEY_MISSING');
    }
    try {
      const [ivHex, tagHex, ciphertextHex] = String(value).split(':');
      const key = crypto.createHash('sha256').update(String(legacyJwtSecret)).digest();
      const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
      decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
      return decipher.update(ciphertextHex, 'hex', 'utf8') + decipher.final('utf8');
    } catch (_error) {
      throw controlledFailure('LEGACY_CREDENTIAL_DECRYPTION_FAILED');
    }
  };

  const decrypt = (value) => {
    if (!value) return value;
    if (isVersionedCiphertext(value)) return decryptVersioned(value);
    if (isLegacyCiphertext(value)) return decryptLegacy(value);
    throw controlledFailure('CREDENTIAL_CIPHERTEXT_INVALID');
  };
  const decryptIfEncrypted = (value) => (!value || !isEncrypted(value) ? value : decrypt(value));
  const needsMigration = (value) => !!value && (!isVersionedCiphertext(value) || String(value).split(':')[2] !== normalizedVersion);
  const reencrypt = (value) => (needsMigration(value) ? encrypt(decryptIfEncrypted(value)) : value);
  return { encrypt, decrypt, decryptIfEncrypted, reencrypt, needsMigration };
};

const runtimeCrypto = () => createCredentialCrypto({
  encryptionKey: process.env.PERSISTED_CREDENTIALS_ENCRYPTION_KEY,
  keyVersion: process.env.PERSISTED_CREDENTIALS_KEY_VERSION || 'v1',
  previousKeys: parsePreviousKeys(process.env.PERSISTED_CREDENTIALS_PREVIOUS_KEYS),
  legacyJwtSecret: process.env.PERSISTED_CREDENTIALS_LEGACY_JWT_SECRET || null,
});

module.exports = {
  ALGORITHM, FORMAT_PREFIX, FORMAT_VERSION, CredentialCryptoError, createCredentialCrypto,
  isEncrypted, isLegacyCiphertext, isVersionedCiphertext,
  encrypt: (value) => runtimeCrypto().encrypt(value),
  decrypt: (value) => runtimeCrypto().decrypt(value),
  decryptIfEncrypted: (value) => runtimeCrypto().decryptIfEncrypted(value),
  reencrypt: (value) => runtimeCrypto().reencrypt(value),
  needsMigration: (value) => runtimeCrypto().needsMigration(value),
};
