const { encrypt, decrypt } = require('./cryptoService');

const CREDENTIAL_STORAGE_STATUS = Object.freeze({
  ENCRYPTED: 'ENCRYPTED_V1',
  LEGACY_PLAINTEXT: 'LEGACY_PLAINTEXT',
  INVALID: 'INVALID',
  MISSING: 'MISSING',
});

const ENCRYPTED_PAYLOAD_PATTERN = /^[a-f0-9]{32}:[a-f0-9]{32}:[a-f0-9]+$/i;
const CREDENTIAL_KEYS = new Set([
  'host', 'port', 'user', 'pass', 'api_key', 'apiKey', 'domain', 'region',
  'server_token', 'smtp_username', 'smtp_password',
]);

class EmailCredentialStorageError extends Error {
  constructor(message, code = 'EMAIL_CREDENTIALS_INVALID') {
    super(message);
    this.name = 'EmailCredentialStorageError';
    this.code = code;
    this.statusCode = 503;
  }
}

const isCredentialObject = (value) => (
  value && typeof value === 'object' && !Array.isArray(value)
);

const hasCredentialFields = (value) => (
  isCredentialObject(value)
  && Object.keys(value).some((key) => CREDENTIAL_KEYS.has(key))
);

const classifyCredentialStorage = (storedCredentials) => {
  if (storedCredentials === null || storedCredentials === undefined) {
    return CREDENTIAL_STORAGE_STATUS.MISSING;
  }

  if (typeof storedCredentials === 'string') {
    return isValidEncryptedCredentials(storedCredentials)
      ? CREDENTIAL_STORAGE_STATUS.ENCRYPTED
      : CREDENTIAL_STORAGE_STATUS.INVALID;
  }

  if (!isCredentialObject(storedCredentials)) {
    return CREDENTIAL_STORAGE_STATUS.INVALID;
  }

  if (Object.prototype.hasOwnProperty.call(storedCredentials, 'encrypted')) {
    return isValidEncryptedCredentials(storedCredentials)
      ? CREDENTIAL_STORAGE_STATUS.ENCRYPTED
      : CREDENTIAL_STORAGE_STATUS.INVALID;
  }

  return hasCredentialFields(storedCredentials)
    ? CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT
    : CREDENTIAL_STORAGE_STATUS.INVALID;
};

const encryptedValue = (storedCredentials) => (
  typeof storedCredentials === 'string'
    ? storedCredentials
    : storedCredentials?.encrypted
);

const isValidEncryptedCredentials = (storedCredentials) => {
  const value = encryptedValue(storedCredentials);
  if (typeof value !== 'string' || !ENCRYPTED_PAYLOAD_PATTERN.test(value)) return false;

  try {
    const parsed = JSON.parse(decrypt(value));
    return isCredentialObject(parsed);
  } catch (_error) {
    return false;
  }
};

const decryptStoredCredentials = (storedCredentials) => {
  const status = classifyCredentialStorage(storedCredentials);
  if (status === CREDENTIAL_STORAGE_STATUS.MISSING) return null;
  if (status === CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT) {
    throw new EmailCredentialStorageError(
      'Email credentials require secure migration before use',
      'EMAIL_CREDENTIALS_MIGRATION_REQUIRED'
    );
  }
  if (status !== CREDENTIAL_STORAGE_STATUS.ENCRYPTED) {
    throw new EmailCredentialStorageError('Stored email credentials are invalid');
  }

  try {
    const parsed = JSON.parse(decrypt(encryptedValue(storedCredentials)));
    if (!isCredentialObject(parsed)) throw new Error('Credentials payload is not an object');
    return parsed;
  } catch (_error) {
    throw new EmailCredentialStorageError('Stored email credentials could not be decrypted');
  }
};

const readLegacyCredentialsForMigration = (storedCredentials) => {
  if (classifyCredentialStorage(storedCredentials) !== CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT) {
    return null;
  }
  return { ...storedCredentials };
};

const encryptCredentials = (credentials) => {
  if (!isCredentialObject(credentials)) {
    throw new EmailCredentialStorageError('Email credentials must be an object');
  }
  return { encrypted: encrypt(JSON.stringify(credentials)) };
};

const sanitizeCredentialMetadata = (storedCredentials) => {
  const status = classifyCredentialStorage(storedCredentials);
  if (status === CREDENTIAL_STORAGE_STATUS.MISSING) return null;

  let decrypted = null;
  if (status === CREDENTIAL_STORAGE_STATUS.ENCRYPTED) {
    try {
      decrypted = decryptStoredCredentials(storedCredentials);
    } catch (_error) {
      decrypted = null;
    }
  }

  return {
    storage_status: status,
    configured: status === CREDENTIAL_STORAGE_STATUS.ENCRYPTED || status === CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT,
    migration_required: status === CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT,
    host: decrypted?.host,
    port: decrypted?.port,
    user: decrypted?.user,
    has_pass: !!decrypted?.pass,
    has_api_key: !!(decrypted?.api_key || decrypted?.apiKey),
  };
};

module.exports = {
  CREDENTIAL_STORAGE_STATUS,
  EmailCredentialStorageError,
  classifyCredentialStorage,
  decryptStoredCredentials,
  readLegacyCredentialsForMigration,
  encryptCredentials,
  sanitizeCredentialMetadata,
};
