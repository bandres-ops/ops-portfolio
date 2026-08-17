import pkg from 'pg';
const { Client } = pkg;
import dotenv from 'dotenv';
dotenv.config();

const client = new Client({
  connectionString: process.env.DATABASE_URL
});

async function main() {
  await client.connect();
  const res = await client.query('SELECT * FROM users');
  console.log('Users:');
  console.table(res.rows);
  await client.end();
}

main().catch(console.error);
