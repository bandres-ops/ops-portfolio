import { describe, expect, it } from 'vitest';

const { containsCanary, findSecretPropertyPaths } = require('../helpers/secretResponseAssertions');

describe('secret response assertions', () => {
  it('allows legitimate metadata and configured-state fields', () => {
    expect(findSecretPropertyPaths({
      credentialsEmail: 'owner@example.test',
      access_token_configured: true,
      metadata: { status: 'connected', provider: 'mercado_pago' },
      credentials: { configured: true, masked: '•••• configurado' },
    })).toEqual([]);
  });

  it.each([
    ['access_token', { payment_methods: { mercado_pago: { access_token: 'dummy' } } }],
    ['client_secret', { oauth: { client_secret: 'dummy' } }],
    ['camelCase access token', { integration: { accessToken: 'dummy' } }],
    ['secret inside an array', { events: [{ settings: [{ mp_refresh_token: 'dummy' }] }] }],
  ])('finds %s by exact secret property name', (_label, response) => {
    expect(findSecretPropertyPaths(response).length).toBeGreaterThan(0);
  });

  it('finds a canary under an unexpected property name through full serialization', () => {
    const tokenA = 'SEC002_TEST_CANARY_A_4a918ad47fef4b26a10a9e708b35d662';
    const response = { metadata: [{ debug: { value: tokenA } }] };
    expect(containsCanary(response, tokenA)).toBe(true);
  });
});
