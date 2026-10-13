const crypto = require('crypto');
const { AppError } = require('../middleware/errorHandler');

const keyFromEnvironment = (env = process.env) => {
  const encoded = env.CARD_PRINT_VAULT_KEY;
  if (typeof encoded !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(encoded)) {
    throw new AppError('El vault de impresión no está configurado.', 503, 'CARD_PRINT_VAULT_UNAVAILABLE');
  }
  const key = Buffer.from(encoded, 'base64');
  // Reject obviously low-diversity values (including repeated-byte examples)
  // while keeping the actual key generation outside the application.
  if (key.length !== 32 || key.toString('base64') !== encoded || new Set(key).size < 16) {
    throw new AppError('El vault de impresión no está configurado.', 503, 'CARD_PRINT_VAULT_UNAVAILABLE');
  }
  return key;
};

const aadFor = ({ organizationId, jobId, itemId, credentialId }) => Buffer.from(
  `card-print-v1|${organizationId}|${jobId}|${itemId}|${credentialId}`,
  'utf8',
);

const encryptPayload = ({ payload, organizationId, jobId, itemId, credentialId, env }) => {
  const key = keyFromEnvironment(env);
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(aadFor({ organizationId, jobId, itemId, credentialId }));
  const ciphertext = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  return { key_version: 1, nonce, ciphertext, auth_tag: cipher.getAuthTag() };
};

const decryptPayload = ({ envelope, organizationId, jobId, itemId, credentialId, env }) => {
  try {
    if (Number(envelope.key_version) !== 1) throw new Error('unsupported key version');
    const decipher = crypto.createDecipheriv('aes-256-gcm', keyFromEnvironment(env), envelope.nonce);
    decipher.setAAD(aadFor({ organizationId, jobId, itemId, credentialId }));
    decipher.setAuthTag(envelope.auth_tag);
    return Buffer.concat([decipher.update(envelope.ciphertext), decipher.final()]).toString('utf8');
  } catch {
    throw new AppError('No se pudo recuperar el material temporal del trabajo.', 409, 'CARD_PRINT_VAULT_INVALID');
  }
};

module.exports = { keyFromEnvironment, aadFor, encryptPayload, decryptPayload };
