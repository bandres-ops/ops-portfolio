const { hashPassword } = require('./hashPassword.js');
const db = require('../../../config/database');
const createUser = async ({ email, password, fullName, role }) => {
  const passwordHash = await hashPassword(password);
  const result = await db.query(
    `INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, $4) RETURNING id, email, full_name, role`,
    [email.toLowerCase(), passwordHash, fullName, role]
  );
  return result.rows[0];
};
module.exports = { createUser };
