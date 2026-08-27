const crypto = require('crypto');
const { AppError } = require('../middleware/errorHandler');

const ALGORITHM = 'aes-256-gcm';
const VERSION = 'v1';
const KEY_VERSION = String(process.env.CONNECTOR_CREDENTIALS_KEY_VERSION || 'v1');

const getKey = () => {
  const raw = String(process.env.CONNECTOR_CREDENTIALS_ENCRYPTION_KEY || '');
  if (!raw) throw new AppError('La configuración segura de credenciales de conectores no está disponible.', 503, 'CONNECTOR_CREDENTIALS_KEY_MISSING');
  let key;
  if (/^[0-9a-f]{64}$/i.test(raw)) key = Buffer.from(raw, 'hex');
  else { try { key = Buffer.from(raw, 'base64'); } catch (_error) { key = null; } }
  if (!key || key.length !== 32) throw new AppError('La clave de credenciales de conectores debe tener 32 bytes.', 503, 'CONNECTOR_CREDENTIALS_KEY_INVALID');
  return key;
};

const aadFor = ({ organizationId, connectorInstallationId, authType }) => `${organizationId}:${connectorInstallationId}:${authType}`;

const encryptCredentialPayload = ({ payload, organizationId, connectorInstallationId, authType }) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new AppError('La credencial debe ser un objeto.', 400, 'CONNECTOR_CREDENTIAL_INVALID');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  cipher.setAAD(Buffer.from(aadFor({ organizationId, connectorInstallationId, authType }), 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  return { version: VERSION, algorithm: ALGORITHM, keyVersion: KEY_VERSION, iv: iv.toString('base64url'), ciphertext: ciphertext.toString('base64url'), authTag: cipher.getAuthTag().toString('base64url') };
};

const decryptCredentialPayload = ({ envelope, organizationId, connectorInstallationId, authType }) => {
  try {
    if (!envelope || envelope.version !== VERSION || envelope.algorithm !== ALGORITHM || !envelope.iv || !envelope.ciphertext || !envelope.authTag) throw new Error('invalid envelope');
    const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), Buffer.from(envelope.iv, 'base64url'));
    decipher.setAAD(Buffer.from(aadFor({ organizationId, connectorInstallationId, authType }), 'utf8'));
    decipher.setAuthTag(Buffer.from(envelope.authTag, 'base64url'));
    const clear = Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext, 'base64url')), decipher.final()]);
    const payload = JSON.parse(clear.toString('utf8'));
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('invalid payload');
    return payload;
  } catch (_error) {
    throw new AppError('Esta integración necesita ser reconectada.', 503, 'CREDENTIAL_DECRYPTION_FAILED');
  }
};

module.exports = { ALGORITHM, VERSION, KEY_VERSION, aadFor, encryptCredentialPayload, decryptCredentialPayload };
