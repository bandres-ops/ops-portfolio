const db = require('../config/database');

const AttendeeRepository = {
  findById: async (id) => {
    return await db.withPublicQuery(
      'SELECT * FROM attendees WHERE id = $1 LIMIT 1',
      [id]
    );
  },
  findEmailById: async (id) => {
    return await db.withPublicQuery(
      'SELECT email FROM attendees WHERE id = $1 LIMIT 1',
      [id]
    );
  },
  findByEmail: async (email) => {
    return await db.withPublicQuery(
      'SELECT * FROM attendees WHERE email = $1 LIMIT 1',
      [email.toLowerCase().trim()]
    );
  }
};

module.exports = AttendeeRepository;
