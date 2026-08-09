const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgres://postgres:postgres@localhost:5432/identifikte' });
pool.query(`
  UPDATE registrations 
  SET ticket_price = 30000.00,
      additional_data = jsonb_set(additional_data, '{total_amount}', '15000')
  WHERE id = '79bad653-4907-4553-909d-62f808475ec8'
`)
.then(() => console.log("Updated Brian Guzman"))
.catch(console.error)
.finally(() => pool.end());
