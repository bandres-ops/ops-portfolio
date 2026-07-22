const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgres://postgres:postgres@localhost:5432/identifikte' });
pool.query("SELECT ticket_price, full_name FROM registrations WHERE ticket_price > 15000")
.then(r => console.log(JSON.stringify(r.rows, null, 2)))
.catch(console.error)
.finally(() => pool.end());
