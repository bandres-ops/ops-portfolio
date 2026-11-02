'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const { validateTestDatabaseTarget } = require('./testDatabaseSafety');

const qrFixturePath = '/tmp/identifikte-phase3-historical-fixture.json';
const outcomes = [];

const targetFor = (envKey, database, port = '5433') => {
  const url = process.env[envKey];
  if (!url) throw new Error(`${envKey} is required.`);
  const env = { ...process.env, NODE_ENV: 'test', TEST_DATABASE_URL: url, DATABASE_URL: url };
  const target = validateTestDatabaseTarget(env, { allowedDatabaseNames: new Set([database]) });
  if (target.host !== '127.0.0.1' || target.port !== port || target.database !== database) {
    throw new Error(`${envKey} must point to the fixed local target 127.0.0.1:${port}/${database}.`);
  }
  return url;
};

const runGroup = (name, envKey, database, files, { paymentsEnabled = 'false', port = '5433' } = {}) => {
  try {
    const databaseUrl = targetFor(envKey, database, port);
    const env = {
      ...process.env,
      NODE_ENV: 'test',
      TEST_DATABASE_URL: databaseUrl,
      DATABASE_URL: databaseUrl,
      PORT: '3001',
      JWT_SECRET: 'release-integration-test-jwt-secret',
      JWT_REFRESH_SECRET: 'release-integration-test-refresh-secret',
      PERSISTED_CREDENTIALS_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
      PERSISTED_CREDENTIALS_KEY_VERSION: 'test-v1',
      FRONTEND_URL: 'http://localhost:5173',
      PAYMENTS_ENABLED: paymentsEnabled,
      LOG_LEVEL: 'silent',
    };
    if (paymentsEnabled === 'true') {
      env.TEST_MERCADOPAGO_ACCESS_TOKEN = 'test-marketplace-token';
      env.MERCADOPAGO_WEBHOOK_SECRET = 'release-test-webhook-secret';
    } else {
      delete env.TEST_MERCADOPAGO_ACCESS_TOKEN;
      delete env.MERCADOPAGO_ACCESS_TOKEN;
      delete env.MERCADOPAGO_WEBHOOK_URL;
      delete env.MERCADOPAGO_WEBHOOK_SECRET;
    }
    const result = spawnSync(process.execPath, [
      'node_modules/vitest/vitest.mjs', 'run', ...files,
      '--no-file-parallelism', '--maxWorkers=1',
    ], { cwd: process.cwd(), env, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`Vitest exited with status ${result.status}.`);
    outcomes.push({ name, passed: true });
  } catch (error) {
    console.error(`[release-integration] ${name} FAILED: ${error.message}`);
    outcomes.push({ name, passed: false, message: error.message });
  }
};

runGroup(
  'API integration (payments enabled, fake provider credentials)',
  'RELEASE_TEST_DATABASE_URL',
  'identifikte_ephemeral_release_fix_test',
  [
    'tests/integration',
    '--exclude', 'tests/integration/paymentsDisabled.integration.test.js',
    '--exclude', 'tests/integration/tenant-isolation.test.js',
    '--exclude', 'tests/integration/historicalQrMigration.integration.test.js',
  ],
  { paymentsEnabled: 'true' },
);

runGroup(
  'payments disabled (no Mercado Pago credentials)',
  'PAYMENTS_DISABLED_TEST_DATABASE_URL',
  'identifikte_ephemeral_release_disabled_test',
  ['tests/integration/paymentsDisabled.integration.test.js'],
);

runGroup(
  'PostgreSQL restricted-role RLS',
  'RLS_TEST_DATABASE_URL',
  'identifikte_ephemeral_phase4_validation_test',
  ['tests/integration/tenant-isolation.test.js'],
);

try {
  const databaseUrl = targetFor(
    'HISTORICAL_QR_TEST_DATABASE_URL',
    'identifikte_ephemeral_phase3_history_fixture_test',
    '5434',
  );
  if (!fs.existsSync(qrFixturePath)) {
    throw new Error(`Original historical QR fixture is missing at ${qrFixturePath}; refusing to invent or bypass it.`);
  }
  const env = {
    ...process.env,
    NODE_ENV: 'test',
    TEST_DATABASE_URL: databaseUrl,
    DATABASE_URL: databaseUrl,
    PORT: '3001',
    JWT_SECRET: 'release-integration-test-jwt-secret',
    JWT_REFRESH_SECRET: 'release-integration-test-refresh-secret',
    PERSISTED_CREDENTIALS_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    PERSISTED_CREDENTIALS_KEY_VERSION: 'test-v1',
    FRONTEND_URL: 'http://localhost:5173',
    PAYMENTS_ENABLED: 'false',
    LOG_LEVEL: 'silent',
  };
  const result = spawnSync(process.execPath, [
    'node_modules/vitest/vitest.mjs', 'run',
    'tests/integration/historicalQrMigration.integration.test.js',
    '--no-file-parallelism', '--maxWorkers=1',
  ], { cwd: process.cwd(), env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Vitest exited with status ${result.status}.`);
  outcomes.push({ name: 'original pre-0116 QR history fixture', passed: true });
} catch (error) {
  console.error(`[release-integration] original pre-0116 QR history fixture FAILED: ${error.message}`);
  outcomes.push({ name: 'original pre-0116 QR history fixture', passed: false, message: error.message });
}

const failures = outcomes.filter(({ passed }) => !passed);
console.log(`\nRelease integration groups: ${outcomes.length - failures.length} passed, ${failures.length} failed.`);
if (failures.length) {
  failures.forEach(({ name, message }) => console.error(`- ${name}: ${message}`));
  process.exitCode = 1;
}
