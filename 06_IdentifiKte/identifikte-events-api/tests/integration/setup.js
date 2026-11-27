import { afterEach, beforeEach, vi } from 'vitest';
import dotenv from 'dotenv';
dotenv.config();

process.env.PORT = process.env.PORT || '3000';
if (!process.env.TEST_DATABASE_URL) {
  throw new Error('TEST_DATABASE_URL required for integration tests');
}
const { validateTestDatabaseTarget } = await import('../../scripts/testDatabaseSafety.js');
validateTestDatabaseTarget(process.env);
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_SECRET = process.env.TEST_JWT_SECRET || 'test-jwt-secret';

process.env.JWT_REFRESH_SECRET = process.env.TEST_JWT_REFRESH_SECRET || 'test-refresh-secret';
process.env.MFA_ENCRYPTION_KEY ||= 'integration-test-mfa-encryption-key-32-bytes-only';
process.env.PERSISTED_CREDENTIALS_ENCRYPTION_KEY = process.env.TEST_PERSISTED_CREDENTIALS_ENCRYPTION_KEY || Buffer.alloc(32, 7).toString('base64');
process.env.PERSISTED_CREDENTIALS_KEY_VERSION = 'test-v1';
process.env.PERSISTED_CREDENTIALS_LEGACY_JWT_SECRET = process.env.JWT_SECRET;
process.env.FRONTEND_URL = process.env.TEST_FRONTEND_URL || 'http://localhost:5173';
process.env.PUBLIC_API_URL = process.env.TEST_PUBLIC_API_URL || 'http://localhost:3000';
if (process.env.PAYMENTS_ENABLED === 'false') {
  delete process.env.MERCADOPAGO_ACCESS_TOKEN;
  delete process.env.MERCADOPAGO_WEBHOOK_URL;
} else {
  process.env.MERCADOPAGO_ACCESS_TOKEN = process.env.TEST_MERCADOPAGO_ACCESS_TOKEN || 'test-mp-token';
  process.env.MERCADOPAGO_WEBHOOK_URL =
    process.env.TEST_MERCADOPAGO_WEBHOOK_URL ||
    'http://localhost:3000/api/public/payments/mercadopago/webhook';
  process.env.PAYMENTS_ENABLED = 'true';
}
process.env.AUTH_COOKIE_SECURE = process.env.TEST_AUTH_COOKIE_SECURE || 'false';
process.env.AUTH_COOKIE_SAMESITE = process.env.TEST_AUTH_COOKIE_SAMESITE || 'lax';
process.env.MERCADOPAGO_CURRENCY_ID = process.env.TEST_MERCADOPAGO_CURRENCY_ID || 'ARS';
process.env.MERCADOPAGO_WEBHOOK_SECRET = process.env.TEST_MERCADOPAGO_WEBHOOK_SECRET || 'integration-test-webhook-secret';
process.env.LOG_LEVEL = 'info';

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const mercadoPagoService = require('../../src/services/mercadoPagoService.js');

beforeEach(() => {
  vi.spyOn(mercadoPagoService, 'createCheckoutPreference').mockImplementation(async () => ({
    preferenceId: 'pref_test',
    checkoutUrl: 'https://example.com/checkout',
    sandboxCheckoutUrl: 'https://example.com/sandbox',
  }));

  vi.spyOn(mercadoPagoService, 'fetchPayment').mockImplementation(async () => {
    throw new Error('fetchPayment mock not configured for this test');
  });

  // Webhook tests model a payment lookup plus the provider's authoritative
  // refund snapshot. An empty result is the synthetic default; refund tests
  // override it with their own provider fixture.
  vi.spyOn(mercadoPagoService, 'fetchPaymentRefunds').mockResolvedValue([]);

  vi.spyOn(mercadoPagoService, 'mapMercadoPagoStatus').mockImplementation((status) => {
    switch (String(status || '').toLowerCase()) {
      case 'approved': return 'paid';
      case 'pending': return 'pending';
      case 'in_process': return 'pending';
      case 'refunded': return 'refunded';
      case 'charged_back': return 'charged_back';
      case 'cancelled': return 'cancelled';
      default: return 'failed';
    }
  });

  vi.spyOn(mercadoPagoService, 'getPaymentReferenceId').mockImplementation((payment) =>
    payment?.external_reference || payment?.metadata?.registration_id || ''
  );

});

afterEach(() => {
  vi.clearAllMocks();
});
