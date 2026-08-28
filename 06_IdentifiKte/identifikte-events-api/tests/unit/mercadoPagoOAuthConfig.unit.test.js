import { describe, expect, it } from 'vitest';
import config from '../../src/services/mercadoPagoOAuthConfig.js';

const {
  CALLBACK_PATH,
  getMercadoPagoOAuthRedirectUri,
  getMissingMercadoPagoOAuthConfig,
} = config;

describe('Mercado Pago OAuth configuration', () => {
  it('builds the callback on the Admin origin', () => {
    expect(getMercadoPagoOAuthRedirectUri({
      adminFrontendUrl: 'https://admin.identifikte.app/',
      frontendUrl: 'https://app.identifikte.com',
    })).toBe(`https://admin.identifikte.app${CALLBACK_PATH}`);
  });

  it('falls back to the frontend origin for backward-compatible local setups', () => {
    expect(getMercadoPagoOAuthRedirectUri({ frontendUrl: 'http://localhost:5173' }))
      .toBe(`http://localhost:5173${CALLBACK_PATH}`);
  });

  it('reports missing OAuth configuration without exposing secrets', () => {
    expect(getMissingMercadoPagoOAuthConfig({
      clientId: 'TEST',
      clientSecret: '',
      redirectUri: null,
    })).toEqual([
      'MERCADOPAGO_CLIENT_ID',
      'MERCADOPAGO_CLIENT_SECRET',
      'ADMIN_FRONTEND_URL',
    ]);
  });

  it('accepts complete production configuration', () => {
    expect(getMissingMercadoPagoOAuthConfig({
      clientId: '123',
      clientSecret: 'secret',
      redirectUri: 'https://admin.identifikte.app/settings/billing/mp-callback',
    })).toEqual([]);
  });

  it('requires the Admin origin in production instead of silently using the attendee origin', () => {
    expect(getMissingMercadoPagoOAuthConfig({
      clientId: '123',
      clientSecret: 'secret',
      redirectUri: 'https://app.identifikte.com/settings/billing/mp-callback',
      requireAdminFrontendUrl: true,
      adminFrontendUrl: '',
    })).toEqual(['ADMIN_FRONTEND_URL']);
  });
});
