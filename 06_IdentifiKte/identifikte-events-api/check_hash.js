require('dotenv').config();
const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const client = new Client({ connectionString: process.env.DATABASE_URL });

client.connect()
  .then(() => client.query("SELECT password_hash FROM users WHERE email = 'admin@identifikte.app'"))
  .then(res => {
    return bcrypt.compare('Arepill0#', res.rows[0].password_hash);
  })
  .then(res => {
    console.log('Password valid:', res);
    return client.end();
  })
  .catch(console.error);
