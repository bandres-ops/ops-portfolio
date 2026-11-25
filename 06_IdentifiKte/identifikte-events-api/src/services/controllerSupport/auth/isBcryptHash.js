const { BCRYPT_HASH_RE } = require('./BCRYPT_HASH_RE.js');
const isBcryptHash = (stored) => typeof stored === 'string' && BCRYPT_HASH_RE.test(stored);
module.exports = { isBcryptHash };
