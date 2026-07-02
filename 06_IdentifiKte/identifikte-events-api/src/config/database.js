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
pool.connect = function (callback) {
  const promise = originalConnect().then(async (client) => {
    const context = tenantStore.getStore();
    
    try {
      if (context) {
        if (context.isSuperadmin || context.bypassRLS) {
          await client.query(`SET SESSION app.is_superadmin = '1'`);
        } else if (context.organizationId) {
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
  });

  if (callback) {
    promise.then(
      (client) => callback(null, client, client.release.bind(client)),
      (err) => callback(err)
    );
  } else {
    return promise;
  }
};

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
};
