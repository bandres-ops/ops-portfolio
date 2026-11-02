import { afterAll } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  createTestStorageDirectory,
  removeTestStorageDirectory,
} = require('./testStorage.js');

// Tests without an explicit DB target must never inherit a developer's or
// production DATABASE_URL. Destructive integration helpers separately require
// TEST_DATABASE_URL and validate it before migration/reset operations.
process.env.PORT = process.env.PORT || '3000';
const testStorageDirectory = createTestStorageDirectory();
process.env.STORAGE_PROVIDER = 'local';
process.env.STORAGE_LOCAL_DIR = testStorageDirectory;
afterAll(() => removeTestStorageDirectory(testStorageDirectory));
if (process.env.TEST_DATABASE_URL) {
  const { validateTestDatabaseTarget } = require('../scripts/testDatabaseSafety.js');
  validateTestDatabaseTarget(process.env);
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
} else {
  process.env.DATABASE_URL = 'postgresql://unit_tests_disabled:disabled@127.0.0.1:1/unit_tests_disabled';
}
process.env.JWT_SECRET = process.env.TEST_JWT_SECRET || 'test-jwt-secret';
process.env.JWT_REFRESH_SECRET = process.env.TEST_JWT_REFRESH_SECRET || 'test-refresh-secret';
process.env.PERSISTED_CREDENTIALS_ENCRYPTION_KEY = process.env.TEST_PERSISTED_CREDENTIALS_ENCRYPTION_KEY || Buffer.alloc(32, 7).toString('base64');
process.env.PERSISTED_CREDENTIALS_KEY_VERSION = 'test-v1';
process.env.PERSISTED_CREDENTIALS_LEGACY_JWT_SECRET = process.env.JWT_SECRET;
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
process.env.CARD_PRINT_VAULT_KEY = process.env.TEST_CARD_PRINT_VAULT_KEY || Buffer.from(Array.from({ length: 32 }, (_, index) => index + 1)).toString('base64');
