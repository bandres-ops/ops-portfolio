require('dotenv').config();
const {pool} = require('./src/config/database');
pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'staff' AND column_name = 'role'")
  .then(r => console.log(r.rows))
  .catch(console.error)
  .finally(()=>pool.end());
