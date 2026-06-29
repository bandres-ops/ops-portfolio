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

// Intercept pool.connect to apply RLS session variables
const originalConnect = pool.connect.bind(pool);
pool.connect = async function () {
  const client = await originalConnect();
  
  const context = tenantStore.getStore();
  
  try {
    if (context) {
      if (context.isSuperadmin || context.bypassRLS) {
        await client.query(`SET SESSION app.is_superadmin = '1'`);
      } else if (context.organizationId) {
        // Safe to inject UUID directly, but parameterized query is better practice.
        // However, SET SESSION does not support parameters. 
        // We ensure it's a UUID at the application boundary.
        await client.query(`SET SESSION app.current_org_id = '${context.organizationId}'`);
        await client.query(`SET SESSION app.is_superadmin = '0'`);
      }
    }
  } catch (err) {
    client.release();
    throw err;
  }
  
  // Intercept client.release to clear session variables
  const originalRelease = client.release.bind(client);
  client.release = function (err) {
    // Reset variables to avoid connection leaks
    client.query(`RESET app.current_org_id; RESET app.is_superadmin;`).catch(e => {
      if (e.message !== 'Connection terminated') {
        logger.error({ err: e }, 'Failed to reset session variables on client release');
      }
    });
    return originalRelease(err);
  };
  
  return client;
};

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
};
