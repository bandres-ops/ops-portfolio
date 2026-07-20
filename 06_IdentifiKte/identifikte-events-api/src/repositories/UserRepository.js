const db = require('../config/database');

const UserRepository = {
  findIdByEmail: async (email) => {
    return await db.query(
      'SELECT id FROM users WHERE email = $1',
      [email.toLowerCase().trim()]
    );
  }
};

module.exports = UserRepository;
