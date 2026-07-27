require('dotenv').config();
const { pool } = require('./src/config/database');
(async () => {
  try {
    const res = await pool.query(`SELECT tablename, indexname FROM pg_indexes WHERE schemaname = 'public'`);
    console.log(JSON.stringify(res.rows, null, 2));
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
})();
