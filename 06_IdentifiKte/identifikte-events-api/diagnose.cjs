const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/identifikte' });

async function run() {
  const arg = process.argv[2];
  if (arg === 'billing') {
    const res = await pool.query("SELECT * FROM billing_details WHERE organization_id = '00000000-0000-0000-0000-000000000001'");
    console.log(res.rows);
  } else if (arg === 'branding') {
    const res = await pool.query("SELECT name, branding FROM organizations WHERE id = '00000000-0000-0000-0000-000000000001'");
    console.log(res.rows[0]);
  }
  process.exit(0);
}
run().catch(console.error);
