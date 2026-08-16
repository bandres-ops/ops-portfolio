require('dotenv').config();
const { Client } = require('pg');
const client = new Client({ connectionString: process.env.DATABASE_URL });

client.connect()
  .then(() => client.query("SELECT id, email, role, status FROM users WHERE email = 'admin@identifikte.app'"))
  .then(res => {
    console.log(res.rows);
    return client.query("SELECT id, email, role, status FROM users WHERE email = 'andres@identifikte.app'");
  })
  .then(res => {
    console.log("Old user:", res.rows);
    return client.end();
  })
  .catch(console.error);
