const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgres://postgres:postgres@localhost:5432/identifikte' });
pool.query("SELECT registration_form_schema FROM events WHERE id = '521dba63-ae80-428b-9b04-0cf96889d041'").then(r => console.dir(r.rows[0].registration_form_schema, {depth: null})).catch(console.error).finally(() => pool.end());
