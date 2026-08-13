require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
async function run() {
  const res = await pool.query("SELECT id, name, slug, registration_form_schema FROM events WHERE slug = 'evento-de-mentira-carga'");
  console.log(JSON.stringify(res.rows, null, 2));
  pool.end();
}
run();
