require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function run() {
  try {
    await pool.query(
      "UPDATE events_base SET registration_form_schema = '{\"fields\":[], \"sections\":[]}'::jsonb, settings = '{\"price\": 0}'::jsonb WHERE slug = 'evento-de-mentira-carga'"
    );
    console.log('Schema reset.');
  } catch (error) {
    console.error(error);
  } finally {
    pool.end();
  }
}
run();
