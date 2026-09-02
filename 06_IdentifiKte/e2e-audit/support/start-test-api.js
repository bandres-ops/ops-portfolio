const path = require('node:path');

if (process.env.NODE_ENV === 'production') throw new Error('E2E API refuses NODE_ENV=production');

process.env.NODE_ENV = 'test';
process.env.PORT = process.env.PORT || '3000';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgresql://testuser:testpassword@127.0.0.1:5433/identifikte_test';
if (!/identifikte_test/i.test(new URL(process.env.DATABASE_URL).pathname)) {
  throw new Error('E2E API requires a database named identifikte_test');
}
process.env.JWT_SECRET = process.env.TEST_JWT_SECRET || 'e2e-jwt-secret';
process.env.JWT_REFRESH_SECRET = process.env.TEST_JWT_REFRESH_SECRET || 'e2e-refresh-secret';
process.env.FRONTEND_URL = process.env.TEST_FRONTEND_URL || 'http://127.0.0.1:5175';
process.env.PUBLIC_API_URL = process.env.E2E_API_URL || 'http://127.0.0.1:3000';
process.env.MERCADOPAGO_ACCESS_TOKEN = 'e2e-mock-token';
process.env.MERCADOPAGO_WEBHOOK_SECRET = 'e2e-webhook-secret-1234';
process.env.MERCADOPAGO_API_BASE_URL = process.env.E2E_MP_URL || 'http://127.0.0.1:3999';
process.env.MERCADOPAGO_WEBHOOK_URL = `${process.env.PUBLIC_API_URL}/api/public/payments/mercadopago/webhook`;
process.env.AUTH_COOKIE_SECURE = 'false';
process.env.AUTH_COOKIE_SAMESITE = 'lax';
process.env.USE_REDIS = process.env.USE_REDIS || 'false';
process.env.REDIS_URL = process.env.REDIS_URL || '';
process.env.LOG_LEVEL = 'silent';
process.env.EMAIL_PROVIDER = 'mock';

const { server } = require(path.resolve(__dirname, '../../identifikte-events-api/src/index.js'));
server.listen(Number(process.env.PORT), '127.0.0.1', () => {
  process.stdout.write(`E2E API listening on ${process.env.PORT}\n`);
});
