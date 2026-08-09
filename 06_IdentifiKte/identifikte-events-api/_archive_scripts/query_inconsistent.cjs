const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgres://postgres:postgres@localhost:5432/identifikte' });
pool.query(`
  SELECT id, full_name, ticket_price, additional_data
  FROM registrations 
  WHERE additional_data->>'text_ffd73ce2' = 'si_vuelvo_con_ustedes'
  AND CAST(ticket_price AS NUMERIC) <= 15000
`)
.then(r => console.log(JSON.stringify(r.rows, null, 2)))
.catch(console.error)
.finally(() => pool.end());
