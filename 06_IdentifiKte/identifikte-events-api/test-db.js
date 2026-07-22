require('dotenv').config();
const db = require('./src/config/database');
db.query("UPDATE users SET role = 'staff', organization_id = '74157bfd-00b9-4c71-a866-84548227a8b1' WHERE email = 'rominaromi960@gmail.com'").then(res => {
  console.log("Updated user!");
  process.exit(0);
}).catch(console.error);
