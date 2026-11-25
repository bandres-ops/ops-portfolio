const { isBcryptHash } = require('./isBcryptHash.js');
const bcrypt = require('bcryptjs');
const { classifyLegacyPasswordHash } = require('./classifyLegacyPasswordHash.js');
const verifyPassword = async (password, stored) => {
  if (!stored) {
    return { valid: false, needsRehash: false, needsPasswordReset: true, hashType: 'missing' };
  }

  if (isBcryptHash(stored)) {
    return {
      valid: await bcrypt.compare(password, stored),
      needsRehash: false,
      needsPasswordReset: false,
      hashType: 'bcrypt',
    };
  }

  // Legacy hashes are deliberately never verified or upgraded in-place.
  // Without the original password in plaintext, migration cannot be done
  // safely. The account must use the password-reset flow instead.
  return {
    valid: false,
    needsRehash: false,
    needsPasswordReset: true,
    hashType: classifyLegacyPasswordHash(stored),
  };
};
module.exports = { verifyPassword };
