const { Pool } = require('pg');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required; no database credentials are embedded in this script.');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function run() {
  // Check a sample event settings for price and capacity
  const ev = await pool.query("SELECT id, name, settings FROM events_base LIMIT 1");
  console.log('Sample event settings:', JSON.stringify(ev.rows[0]?.settings, null, 2));

  // Check registrations columns  
  const cols = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'registrations_base'");
  console.log('Registration columns:', cols.rows.map(r => r.column_name));

  // Check view definition for events and registrations
  const views = await pool.query("SELECT viewname FROM pg_views WHERE schemaname = 'public'");
  console.log('Views:', views.rows.map(r => r.viewname));

  process.exit(0);
}
run().catch(console.error);
