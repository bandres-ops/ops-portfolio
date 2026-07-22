const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/identifikte' });

async function run() {
  const res = await pool.query('SELECT id, name, start_date, end_date FROM events');
  console.table(res.rows);
  process.exit(0);
}
run().catch(console.error);
