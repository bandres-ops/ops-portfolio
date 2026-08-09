require('dotenv').config();
const db = require('./src/config/database');
(async () => {
  const result = await db.query("SELECT full_name, ticket_price, additional_data FROM registrations WHERE full_name ILIKE '%brian%'");
  console.log(JSON.stringify(result.rows, null, 2));
  process.exit(0);
})();
