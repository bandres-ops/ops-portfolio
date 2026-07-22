const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgres://postgres:postgres@localhost:5432/identifikte' });
pool.query("SELECT start_date, end_date FROM events WHERE id = '521dba63-ae80-428b-9b04-0cf96889d041'")
  .then(r => console.log(r.rows))
  .catch(console.error)
  .finally(() => pool.end());
