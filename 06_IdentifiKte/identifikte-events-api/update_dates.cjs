const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgres://postgres:postgres@localhost:5432/identifikte' });

async function updateDates() {
  try {
    const res = await pool.query(`
      UPDATE events 
      SET 
        start_date = '2026-10-03T18:00:00.000Z',
        end_date = '2026-11-04T17:59:00.000Z'
      WHERE id = '521dba63-ae80-428b-9b04-0cf96889d041'
      RETURNING start_date, end_date
    `);
    console.log("Updated dates:", res.rows[0]);
  } catch (err) {
    console.error(err);
  } finally {
    pool.end();
  }
}

updateDates();
