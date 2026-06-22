import { afterEach, vi } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.PORT = process.env.PORT || '3000';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@127.0.0.1:5432/identifikte_test';
process.env.JWT_SECRET = process.env.TEST_JWT_SECRET || 'test-jwt-secret';
process.env.JWT_REFRESH_SECRET = process.env.TEST_JWT_REFRESH_SECRET || 'test-refresh-secret';
process.env.FRONTEND_URL = process.env.TEST_FRONTEND_URL || 'http://localhost:5173';
process.env.PUBLIC_API_URL = process.env.TEST_PUBLIC_API_URL || 'http://localhost:3000';
process.env.MERCADOPAGO_ACCESS_TOKEN = process.env.TEST_MERCADOPAGO_ACCESS_TOKEN || 'test-mp-token';
process.env.MERCADOPAGO_WEBHOOK_URL =
  process.env.TEST_MERCADOPAGO_WEBHOOK_URL ||
  'http://localhost:3000/api/public/payments/mercadopago/webhook';
process.env.AUTH_COOKIE_SECURE = process.env.TEST_AUTH_COOKIE_SECURE || 'false';
process.env.AUTH_COOKIE_SAMESITE = process.env.TEST_AUTH_COOKIE_SAMESITE || 'lax';
process.env.MERCADOPAGO_CURRENCY_ID = process.env.TEST_MERCADOPAGO_CURRENCY_ID || 'ARS';
process.env.LOG_LEVEL = process.env.TEST_LOG_LEVEL || 'silent';

vi.mock('../../src/services/registrationEmail.js', () => ({
  queueRegistrationQrEmail: vi.fn(),
  sendRegistrationQrEmail: vi.fn(async () => ({
    messageId: 'test-message-id',
    accepted: ['test@example.com'],
    rejected: [],
  })),
}));

vi.mock('../../src/services/mercadoPagoService.js', async () => {
  const actual = await vi.importActual('../../src/services/mercadoPagoService.js');

  return {
    ...actual,
    createCheckoutPreference: vi.fn(async () => ({
      preferenceId: 'pref_test',
      checkoutUrl: 'https://example.com/checkout',
      sandboxCheckoutUrl: 'https://example.com/sandbox',
    })),
    fetchPayment: vi.fn(async () => {
      throw new Error('fetchPayment mock not configured for this test');
    }),
  };
});

afterEach(() => {
  vi.clearAllMocks();
});
