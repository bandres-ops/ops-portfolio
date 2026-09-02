const db = require('../identifikte-events-api/src/config/database');

if (process.env.NODE_ENV === 'production' || process.env.APP_ENV === 'production') {
  throw new Error('Performance cleanup refuses production');
}

const organizationId = String(process.env.PERFORMANCE_ORGANIZATION_ID || '').trim();
if (!organizationId) throw new Error('PERFORMANCE_ORGANIZATION_ID is required');

db.withGlobalTransaction({ actor: { type: 'worker', name: 'performance-cleanup' }, reason: 'isolated-performance-fixture-cleanup' }, (client) => (
  client.query('DELETE FROM organizations WHERE id = $1', [organizationId])
)).then(() => console.log('Isolated performance dataset removed')).catch((error) => { console.error('Performance cleanup failed:', error.message); process.exitCode = 1; }).finally(() => db.pool.end());
