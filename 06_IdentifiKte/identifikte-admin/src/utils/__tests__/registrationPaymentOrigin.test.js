import { describe, expect, it } from 'vitest';
import { resolveRegistrationPaymentOrigin, getRegistrationPaymentOriginLabel } from '../registrationPaymentOrigin';

describe('registration payment origin', () => {
  it('does not crash when a registration is null or incomplete', () => {
    expect(getRegistrationPaymentOriginLabel(null)).toBe('Sin determinar');
  });

  it('recognizes a Mercado Pago payment only with provider evidence', () => {
    expect(resolveRegistrationPaymentOrigin({ payment_provider: 'mercadopago', provider_payment_id: 'mp-1' })).toBe('provider');
    expect(getRegistrationPaymentOriginLabel({ payment_provider: 'mercadopago', provider_payment_id: 'mp-1' })).toBe('Mercado Pago');
  });

  it('recognizes bank transfer with a receipt', () => {
    expect(resolveRegistrationPaymentOrigin({ payment_provider: 'manual', additional_data: { comprobante: '/uploads/receipt.png' }, buyer_total: 199 })).toBe('bank_transfer');
    expect(getRegistrationPaymentOriginLabel({ payment_method: 'bank_transfer', payment_provider: 'manual' })).toBe('Transferencia');
  });

  it('recognizes historical receipt evidence without relying on payment provider metadata', () => {
    expect(resolveRegistrationPaymentOrigin({ payment_provider: 'mercadopago', additional_data: { comprobante_pago: '/uploads/comprobante.png' }, buyer_total: 199 })).toBe('bank_transfer');
  });

  it('recognizes a receipt stored under an internal field key using its form label', () => {
    expect(resolveRegistrationPaymentOrigin(
      { additional_data: { field_9f2a: '/uploads/file-123.png' }, buyer_total: 199 },
      { sections: [{ fields: [{ key: 'field_9f2a', label: 'Comprobante de pago' }] }] }
    )).toBe('bank_transfer');
  });

  it('does not fall back to Mercado Pago when origin is unknown', () => {
    expect(resolveRegistrationPaymentOrigin({ payment_provider: 'mercadopago', buyer_total: 199 })).toBe('unknown');
    expect(getRegistrationPaymentOriginLabel({ payment_provider: 'mercadopago', buyer_total: 199 })).toBe('Sin determinar');
  });
});
