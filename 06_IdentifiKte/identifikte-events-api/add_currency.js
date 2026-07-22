require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function addCurrency() {
  try {
    await pool.query(`
      ALTER TABLE organizations 
      ADD COLUMN IF NOT EXISTS currency VARCHAR(3) DEFAULT 'ARS' NOT NULL;
    `);
    console.log("Currency column added.");
  } catch (err) {
    console.error(err);
  } finally {
    pool.end();
  }
}
addCurrency();
