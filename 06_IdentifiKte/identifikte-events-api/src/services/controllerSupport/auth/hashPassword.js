const bcrypt = require('bcryptjs');
const { BCRYPT_ROUNDS } = require('./BCRYPT_ROUNDS.js');
const hashPassword = async (password) => {
  const salt = await bcrypt.genSalt(BCRYPT_ROUNDS);
  return bcrypt.hash(password, salt);
};
module.exports = { hashPassword };
