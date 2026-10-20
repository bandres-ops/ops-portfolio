import { describe, expect, it } from 'vitest';

const { requireOrganizationAccessToken } = require('../../src/services/mercadoPagoService');

describe('Marketplace seller credentials', () => {
  it('requires the organization OAuth token and never substitutes the platform token', () => {
    for (const token of [undefined, '   ']) {
      try {
        requireOrganizationAccessToken(token);
        throw new Error('expected missing organization token to fail');
      } catch (error) {
        expect(error.code).toBe('MP_ORGANIZATION_ACCOUNT_REQUIRED');
      }
    }
  });

  it('uses only the connected organization token', () => {
    expect(requireOrganizationAccessToken(' seller-oauth-token ')).toBe('seller-oauth-token');
  });
});
