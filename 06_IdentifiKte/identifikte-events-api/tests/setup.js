import { afterAll } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  createTestStorageDirectory,
  removeTestStorageDirectory,
} = require('./testStorage.js');

// Global test-only environment. These values are deliberately local/fake and
// are applied before any application module is imported.
process.env.NODE_ENV = 'test';
process.env.PORT = process.env.PORT || '3000';
const testStorageDirectory = createTestStorageDirectory();
process.env.STORAGE_PROVIDER = 'local';
process.env.STORAGE_LOCAL_DIR = testStorageDirectory;
afterAll(() => removeTestStorageDirectory(testStorageDirectory));
const testDatabaseUrl = process.env.TEST_DATABASE_URL || 'postgresql://testuser:testpassword@127.0.0.1:5433/identifikte_test';
const parsedTestDatabaseUrl = new URL(testDatabaseUrl);
const isLocalTestDatabase = ['localhost', '127.0.0.1', '::1'].includes(parsedTestDatabaseUrl.hostname);
const isNamedTestDatabase = /identifikte_test/i.test(parsedTestDatabaseUrl.pathname);

if ((!isLocalTestDatabase || !isNamedTestDatabase) && process.env.ALLOW_EXTERNAL_TEST_DATABASE !== 'true') {
  throw new Error('Refusing to run tests against a non-local/non-test database. Set ALLOW_EXTERNAL_TEST_DATABASE=true only for an explicitly isolated test database.');
}

process.env.DATABASE_URL = testDatabaseUrl;
process.env.JWT_SECRET = process.env.TEST_JWT_SECRET || 'test-jwt-secret';
process.env.JWT_REFRESH_SECRET = process.env.TEST_JWT_REFRESH_SECRET || 'test-refresh-secret';
process.env.FRONTEND_URL = process.env.TEST_FRONTEND_URL || 'http://localhost:5173';
process.env.PUBLIC_API_URL = process.env.TEST_PUBLIC_API_URL || 'http://localhost:3000';
process.env.MERCADOPAGO_ACCESS_TOKEN = process.env.TEST_MERCADOPAGO_ACCESS_TOKEN || 'test-mp-token';
process.env.MERCADOPAGO_WEBHOOK_URL = process.env.TEST_MERCADOPAGO_WEBHOOK_URL || 'http://localhost:3000/api/public/payments/mercadopago/webhook';
process.env.AUTH_COOKIE_SECURE = process.env.TEST_AUTH_COOKIE_SECURE || 'false';
process.env.AUTH_COOKIE_SAMESITE = process.env.TEST_AUTH_COOKIE_SAMESITE || 'lax';
process.env.MERCADOPAGO_CURRENCY_ID = process.env.TEST_MERCADOPAGO_CURRENCY_ID || 'ARS';
process.env.RESEND_API_KEY = process.env.TEST_RESEND_API_KEY || 'test-resend-key';
process.env.USE_REDIS = 'false';
process.env.LOG_LEVEL = process.env.TEST_LOG_LEVEL || 'silent';
