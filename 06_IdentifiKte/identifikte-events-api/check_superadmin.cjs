const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/identifikte' });

async function run() {
  const res = await pool.query("SELECT email, full_name, role FROM users WHERE organization_id = '74157bfd-00b9-4c71-a866-84548227a8b1'");
  console.log('Users in La Lujaneta:', res.rows);
  process.exit(0);
}
run().catch(console.error);
