import { describe, expect, it } from 'vitest';
const { getMercadoPagoAccessToken } = require('../../src/services/eventIntegrationSecretService');

describe('event integration secret resolver', () => {
  it('exposes the legacy credential only to the provider integration path when enabled', () => {
    expect(getMercadoPagoAccessToken({
      payment_methods: { mercado_pago: { enabled: true, access_token: ' secret-fixture ' } },
    })).toBe('secret-fixture');
    expect(getMercadoPagoAccessToken({
      payment_methods: { mercado_pago: { enabled: false, access_token: 'secret-fixture' } },
    })).toBeNull();
    expect(getMercadoPagoAccessToken({})).toBeNull();
  });
});
