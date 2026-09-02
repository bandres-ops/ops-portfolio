const { Pool } = require('pg');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required; no database credentials are embedded in this script.');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function run() {
  const res = await pool.query('SELECT id, name, start_date, end_date FROM events');
  console.table(res.rows);
  process.exit(0);
}
run().catch(console.error);
