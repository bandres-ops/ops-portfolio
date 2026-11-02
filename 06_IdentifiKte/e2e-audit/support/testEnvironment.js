const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const LOCAL_DATABASE_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);
const EPHEMERAL_DATABASE_NAME = /^identifikte_ephemeral_[a-z0-9]+(?:_[a-z0-9]+)*_test$/i;

const configureTestEnvironment = () => {
  if (process.env.NODE_ENV === 'production') throw new Error('IdentifiKte E2E refuses NODE_ENV=production');
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl) throw new Error('E2E requires TEST_DATABASE_URL for a disposable local PostgreSQL database');
  let target;
  try { target = new URL(databaseUrl); } catch { throw new Error('E2E TEST_DATABASE_URL must be a valid PostgreSQL URL'); }
  const databaseName = decodeURIComponent(target.pathname.replace(/^\//, ''));
  if (!['postgres:', 'postgresql:'].includes(target.protocol)
      || !LOCAL_DATABASE_HOSTS.has(target.hostname)
      || !target.port
      || decodeURIComponent(target.username) !== 'testuser'
      || !EPHEMERAL_DATABASE_NAME.test(databaseName)) {
    throw new Error('E2E refuses destructive database targets; use local identifikte_ephemeral_<purpose>_test');
  }
  if (process.env.DATABASE_URL && process.env.DATABASE_URL !== databaseUrl) {
    throw new Error('E2E DATABASE_URL must match the validated TEST_DATABASE_URL');
  }
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = databaseUrl;
  process.env.PORT = process.env.PORT || '3000';
  process.env.JWT_SECRET = 'e2e-jwt-secret-only';
  process.env.JWT_REFRESH_SECRET = 'e2e-refresh-secret-only';
  process.env.PERSISTED_CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 42).toString('base64');
  process.env.PERSISTED_CREDENTIALS_KEY_VERSION = 'v1';
  process.env.FRONTEND_URL = process.env.TEST_FRONTEND_URL || 'http://127.0.0.1:5175';
  process.env.PUBLIC_API_URL = process.env.E2E_API_URL || 'http://127.0.0.1:3000';
  process.env.MERCADOPAGO_ACCESS_TOKEN = 'e2e-mock-token-only';
  process.env.MERCADOPAGO_WEBHOOK_SECRET = 'e2e-webhook-secret-only-1234';
  process.env.MERCADOPAGO_API_BASE_URL = process.env.E2E_MP_URL || 'http://127.0.0.1:3999';
  process.env.MERCADOPAGO_WEBHOOK_URL = `${process.env.PUBLIC_API_URL}/api/public/payments/mercadopago/webhook`;
  process.env.AUTH_COOKIE_SECURE = 'false';
  process.env.AUTH_COOKIE_SAMESITE = 'lax';
  process.env.USE_REDIS = 'false';
  process.env.REDIS_URL = '';
  const storageDirectory = process.env.STORAGE_LOCAL_DIR || path.join(os.tmpdir(), 'identifikte-test-storage-e2e');
  if (path.resolve(storageDirectory) !== storageDirectory
      || path.dirname(storageDirectory) !== os.tmpdir()
      || !path.basename(storageDirectory).startsWith('identifikte-test-storage-')) {
    throw new Error('E2E storage must be a dedicated IdentifiKte directory directly inside the system temp directory');
  }
  fs.mkdirSync(storageDirectory, { recursive: true });
  const storageStat = fs.lstatSync(storageDirectory);
  if (!storageStat.isDirectory() || storageStat.isSymbolicLink()) {
    throw new Error('E2E storage must be a real directory and cannot be a symlink');
  }
  process.env.STORAGE_LOCAL_DIR = storageDirectory;
  process.env.PAYMENTS_ENABLED = 'true';
  process.env.LOG_LEVEL = 'silent';
  process.env.EMAIL_PROVIDER = 'mock';
};

module.exports = { configureTestEnvironment };

