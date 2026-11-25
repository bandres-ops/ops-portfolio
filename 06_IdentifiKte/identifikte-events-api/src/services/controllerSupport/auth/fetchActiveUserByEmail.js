const db = require('../../../config/database');
const fetchActiveUserByEmail = async (email) => {
  const result = await db.query(
    `SELECT *
     FROM users
     WHERE email = $1 AND status = 'active'
     LIMIT 1`,
    [email.toLowerCase()]
  );

  return result.rows[0];
};
module.exports = { fetchActiveUserByEmail };
