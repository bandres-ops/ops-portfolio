require('dotenv').config();
const db = require('./src/config/database');
(async () => {
  const result = await db.query("SELECT id, settings FROM events WHERE slug = 'peregrinacion-octubre-2026-e5a26c'");
  const event = result.rows[0];
  if (event) {
    let settings = event.settings || {};
    settings.payment_methods = { manual: { enabled: true, alias: 'asdsad', cbu_cvu: '1234567890123456789012', account_holder: 'asdad', instructions: 'asdasd' } };
    settings.allow_offline_payments = true;
    await db.query("UPDATE events SET settings = $1 WHERE id = $2", [JSON.stringify(settings), event.id]);
    console.log('DB patched successfully.');
  }
  process.exit(0);
})();
