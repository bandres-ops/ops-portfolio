require('dotenv').config();
const { Client } = require('pg');
const client = new Client({ connectionString: process.env.DATABASE_URL });

client.connect()
  .then(() => client.query("SELECT id, email, role, full_name, organization_id FROM users WHERE email = 'administracion@lalujaneta.com'"))
  .then(res => {
    console.log("User:", res.rows);
    return client.query("SELECT * FROM organizations");
  })
  .then(res => {
    console.log("Organizations:", res.rows.length, res.rows.map(o => o.name));
    return client.query("SELECT * FROM events");
  })
  .then(res => {
    console.log("Events:", res.rows.length);
    return client.end();
  })
  .catch(console.error);
