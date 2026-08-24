const fs = require('fs');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

async function main() {
  try {
    const sql = fs.readFileSync('./db/migrations/039_simplify_plans/up.sql', 'utf8');
    await pool.query(sql);
    console.log("Migration 039 applied successfully.");
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}

main();
