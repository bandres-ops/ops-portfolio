require('dotenv').config();
const { pool } = require('./src/config/database');
(async () => {
  try {
    const res = await pool.query(
      "UPDATE events SET slug = '52-peregrinacion-juvenil-a-lujan' WHERE slug = 'pere-4baae3' RETURNING id, name, slug"
    );
    console.log(res.rows);
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
})();
