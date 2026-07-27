require('dotenv').config();
const { pool } = require('./src/config/database');
(async () => {
  try {
    const res = await pool.query("SELECT registration_form_schema FROM events WHERE slug = '52-peregrinacion-juvenil-a-lujan'");
    console.log(JSON.stringify(res.rows[0].registration_form_schema, null, 2));
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
})();
