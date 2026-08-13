const { Pool } = require('pg');
const { logger } = require('./logger');
const { tenantStore } = require('../middleware/tenantContext');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err) => {
  logger.error({ err }, 'Unexpected error on idle client');
  process.exit(1);
});

// Helper to apply RLS variables inside a transaction
// Note: MUST be called inside a BEGIN ... COMMIT block with 'true' (local to transaction)
// to support PgBouncer transaction-mode pools (like Neon).
const applyContext = async (client, context) => {
  if (!context) return;
  if (context.isSuperadmin || context.bypassRLS) {
    await client.query(`SELECT set_config('app.is_superadmin', '1', true)`);
  } else if (context.organizationId) {
    await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [String(context.organizationId)]);
    await client.query(`SELECT set_config('app.is_superadmin', '0', true)`);
  }
};

module.exports = {
  query: async (text, params) => {
    const context = tenantStore.getStore();
    
    // If we have a tenant context, we MUST wrap the query in a transaction
    // to ensure set_config applies correctly in PgBouncer transaction mode.
    if (context && (context.isSuperadmin || context.bypassRLS || context.organizationId)) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await applyContext(client, context);
        const res = await client.query(text, params);
        await client.query('COMMIT');
        return res;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }
    
    // If no context, just run the query normally
    return pool.query(text, params);
  },
  pool,
  applyContext,
};
