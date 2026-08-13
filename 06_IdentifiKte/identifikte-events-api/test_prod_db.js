require('dotenv').config();
const { Client } = require('pg');

async function checkProdDb() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  
  try {
    const res = await client.query(`
      SELECT table_name, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text::int as row_count
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
    `);
    console.table(res.rows);
  } catch (err) {
    console.error('DB Error:', err.message);
  } finally {
    await client.end();
  }
}

checkProdDb();
