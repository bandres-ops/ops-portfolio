const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgres://postgres:postgres@localhost:5432/identifikte' });
pool.query("SELECT ticket_price, additional_data, email FROM registrations WHERE full_name LIKE '%Brian Guzman%'")
.then(r => console.log(JSON.stringify(r.rows, null, 2)))
.catch(console.error)
.finally(() => pool.end());
