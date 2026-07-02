const db = require('./identifikte-events-api/src/config/database');
async function run() {
  const res = await db.query('SELECT id, name, active_plan_id FROM organizations;');
  console.log(res.rows);
  process.exit(0);
}
run();
