const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgres://postgres:postgres@localhost:5432/identifikte' });
pool.query("SELECT payment_status, additional_data FROM registrations WHERE full_name = 'Romina'")
.then(r => console.log(JSON.stringify(r.rows, null, 2)))
.catch(console.error)
.finally(() => pool.end());
