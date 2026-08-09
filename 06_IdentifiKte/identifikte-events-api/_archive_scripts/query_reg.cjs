const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgres://postgres:postgres@localhost:5432/identifikte' });
pool.query('SELECT * FROM registrations ORDER BY created_at DESC LIMIT 1').then(r => console.log(r.rows)).finally(() => pool.end());
