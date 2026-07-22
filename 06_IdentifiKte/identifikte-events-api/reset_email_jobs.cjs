const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/identifikte' });

async function run() {
  const res = await pool.query(`UPDATE email_jobs SET status = 'pending', attempts = 0, available_at = NOW() WHERE status = 'failed'`);
  console.log('Reset', res.rowCount, 'failed email jobs back to pending');
  process.exit(0);
}
run().catch(console.error);
