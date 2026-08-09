const db = require('./identifikte-events-api/src/config/database');
async function run() {
  const result = await db.query(`
    SELECT e.id, e.name, u.organization_id
    FROM events e
    JOIN users u ON e.admin_id = u.id
    LEFT JOIN organizations o ON u.organization_id = o.id
    ORDER BY e.created_at DESC LIMIT 1
  `);
  console.log(result.rows);
  process.exit(0);
}
run();
