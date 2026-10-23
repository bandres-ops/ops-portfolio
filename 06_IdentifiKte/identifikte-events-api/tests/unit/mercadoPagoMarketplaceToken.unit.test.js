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

import { fetchPayment } from '../../src/services/mercadoPagoService';

describe('ticket payment lookup seller isolation', () => {
  it('refuses to query a ticket payment without an organization token even if a global token exists', async () => {
    const previous = process.env.MERCADOPAGO_ACCESS_TOKEN;
    process.env.MERCADOPAGO_ACCESS_TOKEN = 'platform-token-must-not-be-used';
    await expect(fetchPayment('payment-123')).rejects.toMatchObject({ code: 'MP_ORGANIZATION_ACCOUNT_REQUIRED' });
    process.env.MERCADOPAGO_ACCESS_TOKEN = previous;
  });
});
