require('dotenv').config();
const {pool} = require('./src/config/database');
pool.query(`
  SELECT pg_get_constraintdef(c.oid)
  FROM pg_constraint c
  JOIN pg_namespace n ON n.oid = c.connamespace
  WHERE c.conname = 'staff_role_check'
`)
  .then(r => console.log(r.rows))
  .catch(console.error)
  .finally(()=>pool.end());
