const MIGRATION_FIXTURE_DATABASE_NAMES = new Set([
  'identifikte_ephemeral_phase2_migration_test',
  'identifikte_ephemeral_phase3_migration_test',
]);

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);
const EPHEMERAL_TEST_DATABASE_PATTERN = /^identifikte_ephemeral_[a-z0-9]+(?:_[a-z0-9]+)*_test$/;

const validateTestDatabaseTarget = (env = process.env, { allowedDatabaseNames = null } = {}) => {
  if (env.NODE_ENV !== 'test') {
    throw new Error('Destructive integration tests require NODE_ENV=test');
  }
  if (!env.TEST_DATABASE_URL) {
    throw new Error('TEST_DATABASE_URL required for destructive integration tests');
  }

  let target;
  try {
    target = new URL(env.TEST_DATABASE_URL);
  } catch {
    throw new Error('TEST_DATABASE_URL must be a valid PostgreSQL URL');
  }

  const database = decodeURIComponent(target.pathname.replace(/^\//, ''));
  if (!['postgres:', 'postgresql:'].includes(target.protocol)
      || !LOCAL_HOSTS.has(target.hostname)
      || !target.port
      || decodeURIComponent(target.username) !== 'testuser'
      || database === 'identifikte_test'
      || database.length > 63
      || !EPHEMERAL_TEST_DATABASE_PATTERN.test(database)
      || (allowedDatabaseNames && !allowedDatabaseNames.has(database))) {
    throw new Error('Refusing destructive integration DB target; use a local database named identifikte_ephemeral_<purpose>_test');
  }

  if (env.DATABASE_URL && env.DATABASE_URL !== env.TEST_DATABASE_URL) {
    throw new Error('DATABASE_URL must exactly match the validated TEST_DATABASE_URL');
  }

  return {
    host: target.hostname,
    port: target.port,
    database,
    user: decodeURIComponent(target.username),
  };
};

const runWithDisposableTestDatabase = (operation, { env = process.env, logger = console } = {}) => {
  const target = validateTestDatabaseTarget(env);
  logger.info?.(`[integration-db] host=${target.host} port=${target.port} database=${target.database} user=${target.user}`);
  return operation(target);
};

module.exports = {
  MIGRATION_FIXTURE_DATABASE_NAMES,
  EPHEMERAL_TEST_DATABASE_PATTERN,
  validateTestDatabaseTarget,
  runWithDisposableTestDatabase,
};
