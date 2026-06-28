require('dotenv').config();
const { pool } = require('./src/config/database');
pool.query('SELECT id, name, slug, status FROM events WHERE slug = $1', ['prueba-mayo-26-4fd6aa']).then(res => {
  console.log(res.rows);
  process.exit(0);
}).catch(e => {
  console.error(e);
  process.exit(1);
});
