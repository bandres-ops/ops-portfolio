const { Pool } = require('pg');
const { logger } = require('./logger');
const { tenantStore, runWithGlobalContext } = require('../middleware/tenantContext');

const rawPool = new Pool({ connectionString: process.env.DATABASE_URL });

rawPool.on('error', (err) => {
  logger.error({ err }, 'Unexpected error on idle client');
  process.exit(1);
});

const createDatabaseError = (code, message) => {
  const error = new Error(message);
  error.code = code;
  error.statusCode = 500;
  return error;
};

// RLS settings are transaction-local so pooled connections cannot leak a
// previous organization into the next request.
const applyContext = async (client, context = {}) => {
  const isGlobal = context.globalAuthorization === true
    && context.scope === 'global'
    && context.isSuperadmin === true;
  const organizationId = context.organizationId ? String(context.organizationId) : '';

  if (!isGlobal && !organizationId && context.scope !== 'public') {
    throw createDatabaseError('TENANT_CONTEXT_REQUIRED', 'Tenant context is required for this database transaction');
  }

  await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [isGlobal ? '' : organizationId]);
  await client.query(`SELECT set_config('app.is_superadmin', $1, true)`, [isGlobal ? '1' : '0']);
  await client.query(`SELECT set_config('app.public_domain', $1, true)`, [context.publicDomain || '']);
  await client.query(`SELECT set_config('app.current_attendee_id', $1, true)`, [context.attendeeId || '']);
  const attendeeIdentityIds = Array.isArray(context.attendeeIdentityIds)
    ? context.attendeeIdentityIds.map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id))
    : [];
  await client.query(`SELECT set_config('app.attendee_identity_ids', $1, true)`, [attendeeIdentityIds.length ? `{${attendeeIdentityIds.join(',')}}` : '']);
};

const wrapClient = (client) => {
  if (client.__isWrapped) {
    client.__contextApplied = false;
    return client;
  }

  const originalQuery = client.query.bind(client);
  client.__originalQuery = originalQuery;

  client.query = async (...args) => {
    const text = typeof args[0] === 'string' ? args[0] : args[0]?.text;
    if (!client.__contextApplied) {
      if (!/^\s*BEGIN\b/i.test(text || '')) {
        throw createDatabaseError(
          'TENANT_TRANSACTION_REQUIRED',
          'A connected database client must begin a transaction before executing queries'
        );
      }
      const result = await originalQuery(...args);
      // Use originalQuery inside applyContext to bypass the wrapper check
      await applyContext({ query: originalQuery }, tenantStore.getStore());
      client.__contextApplied = true;
      return result;
    }
    return originalQuery(...args);
  };

  client.__isWrapped = true;
  client.__contextApplied = false;
  return client;
};

const connect = async () => wrapClient(await rawPool.connect());

const withTransaction = async (callback) => {
  if (!tenantStore.getStore()) {
    throw createDatabaseError('TENANT_CONTEXT_REQUIRED', 'Database transaction requires an explicit tenant, public, or global context');
  }
  const client = await connect();
  let clientDestroyed = false;
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.__originalQuery('ROLLBACK');
    } catch (rollbackError) {
      logger.error({ err: rollbackError }, 'Failed to rollback database transaction; destroying client');
      client.release(rollbackError);
      clientDestroyed = true;
      throw err;
    }
    throw err;
  } finally {
    if (!clientDestroyed) client.release();
  }
};

const query = async (text, params) => {
  if (!tenantStore.getStore()) {
    throw createDatabaseError('TENANT_CONTEXT_REQUIRED', 'Database query requires an explicit tenant, public, or global context');
  }
  return withTransaction((client) => client.query(text, params));
};

const withTenantTransaction = async (organizationId, callback) => {
  if (!organizationId) throw createDatabaseError('TENANT_CONTEXT_REQUIRED', 'organizationId is required');
  return tenantStore.run({ organizationId: String(organizationId), scope: 'tenant' }, () => withTransaction(callback));
};

const withTenantQuery = (organizationId, text, params) => (
  withTenantTransaction(organizationId, (client) => client.query(text, params))
);

const withAttendeeTenantTransaction = (organizationId, attendeeId, callback, identityIds = []) => {
  const { withAttendeeTenantContext } = require('../middleware/tenantContext');
  return withAttendeeTenantContext(organizationId, attendeeId, () => withTransaction(callback), identityIds);
};

const withAttendeePublicTransaction = (attendeeId, identityIds, callback) => {
  const { withAttendeePublicContext } = require('../middleware/tenantContext');
  return withAttendeePublicContext(attendeeId, identityIds, () => withTransaction(callback));
};

const withGlobalTransaction = async ({ actor, reason } = {}, callback) => {
  return runWithGlobalContext({ actor, reason }, () => withTransaction(callback));
};

const withGlobalQuery = ({ actor, reason } = {}, text, params) => (
  withGlobalTransaction({ actor, reason }, (client) => client.query(text, params))
);

const withPublicTransaction = (callback) => tenantStore.run({ scope: 'public' }, () => withTransaction(callback));
const withPublicQuery = (text, params) => withPublicTransaction((client) => client.query(text, params));

const contextAwarePool = {
  connect,
  query,
  end: (...args) => rawPool.end(...args),
  on: (...args) => rawPool.on(...args),
};

module.exports = {
  query,
  pool: contextAwarePool,
  rawPool,
  applyContext,
  withTransaction,
  withTenantTransaction,
  withTenantQuery,
  withAttendeeTenantTransaction,
  withAttendeePublicTransaction,
  withGlobalTransaction,
  withGlobalQuery,
  withPublicTransaction,
  withPublicQuery,
};
