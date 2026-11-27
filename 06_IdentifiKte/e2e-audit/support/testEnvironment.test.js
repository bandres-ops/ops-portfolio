const { afterEach, test } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { configureTestEnvironment } = require('./testEnvironment');

const keys = [
  'NODE_ENV', 'TEST_DATABASE_URL', 'DATABASE_URL', 'PORT', 'JWT_SECRET',
  'JWT_REFRESH_SECRET', 'TEST_FRONTEND_URL', 'E2E_API_URL', 'E2E_MP_URL',
  'MERCADOPAGO_ACCESS_TOKEN', 'MERCADOPAGO_WEBHOOK_SECRET',
  'MERCADOPAGO_API_BASE_URL', 'MERCADOPAGO_WEBHOOK_URL', 'AUTH_COOKIE_SECURE',
  'AUTH_COOKIE_SAMESITE', 'USE_REDIS', 'REDIS_URL', 'STORAGE_LOCAL_DIR',
  'PAYMENTS_ENABLED', 'LOG_LEVEL', 'EMAIL_PROVIDER',
];
const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of keys) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
});

const configure = (databaseUrl = 'postgresql://testuser:testpassword@127.0.0.1:5432/identifikte_ephemeral_ci_e2e_test') => {
  process.env.NODE_ENV = 'test';
  process.env.TEST_DATABASE_URL = databaseUrl;
  delete process.env.DATABASE_URL;
  configureTestEnvironment();
};

test('configures only the local ephemeral test database and fixed mock integrations', () => {
  configure();
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  assert.equal(process.env.PAYMENTS_ENABLED, 'true');
  assert.equal(process.env.USE_REDIS, 'false');
  assert.match(process.env.MERCADOPAGO_API_BASE_URL, /^http:\/\/127\.0\.0\.1:/);
  assert.equal(path.dirname(process.env.STORAGE_LOCAL_DIR), os.tmpdir());
  assert.match(path.basename(process.env.STORAGE_LOCAL_DIR), /^identifikte-test-storage-/);
  assert.match(process.env.JWT_SECRET, /only$/);
});

test('requires an explicit disposable test database URL', () => {
  process.env.NODE_ENV = 'test';
  delete process.env.TEST_DATABASE_URL;
  assert.throws(configureTestEnvironment, /TEST_DATABASE_URL/);
});

test('rejects production mode, remote hosts, non-test roles, and non-ephemeral databases', () => {
  process.env.NODE_ENV = 'production';
  assert.throws(configureTestEnvironment, /refuses NODE_ENV=production/);
  process.env.NODE_ENV = 'test';
  for (const url of [
    'postgresql://testuser:pw@example.com:5432/identifikte_ephemeral_ci_e2e_test',
    'postgresql://appuser:pw@127.0.0.1:5432/identifikte_ephemeral_ci_e2e_test',
    'postgresql://testuser:pw@127.0.0.1:5432/identifikte_test',
    'not a database URL',
  ]) {
    process.env.TEST_DATABASE_URL = url;
    delete process.env.DATABASE_URL;
    assert.throws(configureTestEnvironment, /E2E/);
  }
});

test('rejects a DATABASE_URL that differs from the validated test target', () => {
  process.env.NODE_ENV = 'test';
  process.env.TEST_DATABASE_URL = 'postgresql://testuser:pw@127.0.0.1:5432/identifikte_ephemeral_ci_e2e_test';
  process.env.DATABASE_URL = 'postgresql://testuser:pw@127.0.0.1:5432/other_database';
  assert.throws(configureTestEnvironment, /must match/);
});

