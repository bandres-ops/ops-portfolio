import { describe, expect, it } from 'vitest';
import {
  ACTIVE_BILLING_PROVIDER,
  resolveBillingProvider,
} from '../../src/services/billing/billingService';

describe('billing provider resolution', () => {
  it('uses Mercado Pago when provider is omitted', () => {
    expect(resolveBillingProvider()).toBe(ACTIVE_BILLING_PROVIDER);
    expect(resolveBillingProvider('mercadopago')).toBe('mercadopago');
  });

  it('rejects future or unknown providers instead of falling back', () => {
    expect(() => resolveBillingProvider('stripe')).toThrowError(/no está activo/);
    expect(() => resolveBillingProvider('unknown')).toThrowError(/no está activo/);
  });
});
