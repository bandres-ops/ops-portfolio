require('dotenv').config();
const { Client } = require('pg');

async function test() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  
  try {
    const res = await client.query('SELECT count(*) FROM users');
    console.log('Total users (raw):', res.rows[0].count);
    
    if (parseInt(res.rows[0].count) > 0) {
      const users = await client.query('SELECT email, password_hash, role, organization_id FROM users LIMIT 5');
      console.log('Users:', users.rows);
    }
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    await client.end();
  }
}
test();
