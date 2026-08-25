require('dotenv').config();

const db = require('../src/config/database');
const { logger } = require('../src/config/logger');
const { runWithTenantContext } = require('../src/middleware/tenantContext');

const main = async () => {
  const result = await runWithTenantContext(
    { scope: 'global', isSuperadmin: true, bypassRLS: true },
    () => db.query(`
      SELECT p.plan_code, p.name, COUNT(o.id)::int AS organizations
      FROM plans p
      LEFT JOIN organizations o ON o.active_plan_id = p.id
      WHERE p.plan_code IN ('starter', 'business')
         OR LOWER(p.name) IN ('starter', 'business')
      GROUP BY p.plan_code, p.name
      ORDER BY p.plan_code
    `)
  );

  if (result.rows.length === 0) {
    console.log('No Starter/Business organizations detected.');
    return;
  }

  for (const row of result.rows) {
    console.log(`${row.plan_code || row.name}: ${row.organizations} organizations`);
  }
  console.log('No data was modified.');
};

main().catch((error) => {
  logger.error({ err: error }, 'Legacy plan audit failed');
  process.exitCode = 1;
});
