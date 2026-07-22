const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgres://postgres:postgres@localhost:5432/identifikte' });
pool.query("SELECT full_name, ticket_price, payment_status FROM registrations WHERE event_id = '521dba63-ae80-428b-9b04-0cf96889d041' AND payment_status = 'paid'")
.then(r => console.log(JSON.stringify(r.rows, null, 2)))
.catch(console.error)
.finally(() => pool.end());
