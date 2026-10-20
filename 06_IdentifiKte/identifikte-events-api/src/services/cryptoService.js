const crypto = require('crypto');
const { JWT_SECRET } = require('../config/env');

const ALGORITHM = 'aes-256-gcm';

// We derive a 32-byte key from JWT_SECRET to ensure it's always the right length for aes-256
const ENCRYPTION_KEY = crypto.createHash('sha256').update(String(JWT_SECRET)).digest();

/**
 * Encrypts a string (e.g. an API Key)
 * @param {string} text - The text to encrypt
 * @returns {string} - Base64 encoded string: iv:authTag:encryptedData
 */
const encrypt = (text) => {
  if (!text) return text;
  
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
  
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  const authTag = cipher.getAuthTag().toString('hex');
  
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
};

/**
 * Decrypts a string
 * @param {string} encryptedText - The encrypted string format: iv:authTag:encryptedData
 * @returns {string} - The decrypted text
 */
const decrypt = (encryptedText) => {
  if (!encryptedText) return encryptedText;
  
  try {
    const parts = encryptedText.split(':');
    if (parts.length !== 3) {
      throw new Error('Formato de texto encriptado inválido');
    }
    
    const [ivHex, authTagHex, encryptedHex] = parts;
    
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    
    const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
    decipher.setAuthTag(authTag);
    
    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (_error) {
    throw new Error('Error al desencriptar la credencial');
  }
};

// OAuth credentials already stored before encryption was introduced are kept
// readable so existing organizations do not need to reconnect immediately.
const decryptIfEncrypted = (value) => {
  if (!value) return value;
  const parts = String(value).split(':');
  if (parts.length !== 3) return value;
  return decrypt(value);
};

module.exports = {
  encrypt,
  decrypt,
  decryptIfEncrypted,
};
