const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/identifikte' });

async function run() {
  const res = await pool.query(`
    SELECT table_type 
    FROM information_schema.tables 
    WHERE table_name = 'registrations';
  `);
  console.log('Type:', res.rows[0].table_type);
  
  const res2 = await pool.query(`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE tablename = 'registrations_base';
  `);
  console.log('Base Indexes:', res2.rows);
  process.exit(0);
}
run().catch(console.error);
