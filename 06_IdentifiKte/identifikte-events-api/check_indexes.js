require('dotenv').config();
const db = require('./src/config/database');
(async () => {
  const res = await db.query("SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'registrations'");
  console.log(res.rows);
  process.exit(0);
})();
