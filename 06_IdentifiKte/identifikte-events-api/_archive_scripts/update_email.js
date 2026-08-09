const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/identifikte' });

async function run() {
  await pool.query(`UPDATE organizations SET email_settings = jsonb_set(COALESCE(email_settings, '{}'::jsonb), '{sender_email}', '"administracion@lalujaneta.com"')`);
  console.log('Updated!');
  process.exit(0);
}
run().catch(console.error);
