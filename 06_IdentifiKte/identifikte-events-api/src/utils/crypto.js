const crypto = require('crypto');
const { MFA_ENCRYPTION_KEY } = require('../config/env');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // Recommeded for GCM
const AUTH_TAG_LENGTH = 16;

const encryptData = (text) => {
  if (!MFA_ENCRYPTION_KEY || MFA_ENCRYPTION_KEY.length < 32) {
    throw new Error('MFA_ENCRYPTION_KEY must be set and be at least 32 characters long to enable MFA');
  }

  // Use the first 32 bytes of the key string. 
  // If it's a hex string, it should ideally be 64 characters long to provide full 256 bits of entropy.
  // We use utf8 if it's not a hex string, but let's assume it's just a raw 32+ char string or 64 char hex.
  const key = Buffer.from(MFA_ENCRYPTION_KEY, 'utf8').subarray(0, 32);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
};

const decryptData = (encryptedText) => {
  if (!MFA_ENCRYPTION_KEY || MFA_ENCRYPTION_KEY.length < 32) {
    throw new Error('MFA_ENCRYPTION_KEY must be set to decrypt MFA secrets');
  }
  
  const key = Buffer.from(MFA_ENCRYPTION_KEY, 'utf8').subarray(0, 32);
  const parts = encryptedText.split(':');
  
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted text format');
  }
  
  const iv = Buffer.from(parts[0], 'hex');
  const authTag = Buffer.from(parts[1], 'hex');
  const encrypted = parts[2];
  
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
};

module.exports = {
  encryptData,
  decryptData
};
