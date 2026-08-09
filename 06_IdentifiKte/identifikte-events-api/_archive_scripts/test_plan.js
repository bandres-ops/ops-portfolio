require('dotenv').config();
const db = require('./src/config/database');
(async () => {
  try {
    await db.query("UPDATE plans SET price = '19.00', limits = jsonb_set(limits, '{marketplace_fee_percent}', '5.5', true) WHERE name = 'Pro'");
    await db.query("UPDATE plans SET price = '59.00', limits = jsonb_set(limits, '{marketplace_fee_percent}', '3.5', true) WHERE name = 'Business'");
    console.log('Database plans updated');
  } catch(e) {
    console.error(e);
  }
  process.exit(0);
})();
