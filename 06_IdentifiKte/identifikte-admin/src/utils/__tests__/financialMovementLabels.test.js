import { describe, expect, it } from 'vitest';
import { financialMovementLabel } from '../financialMovementLabels';

describe('financial movement labels', () => {
  it('uses clear Spanish labels for ledger actions, including checkout creation', () => {
    expect(financialMovementLabel('checkout_created')).toBe('Pago iniciado');
    expect(financialMovementLabel('payment_approved')).toBe('Cobro aprobado');
    expect(financialMovementLabel('refund')).toBe('Reembolso');
  });

  it('does not expose unknown ledger keys in the main view', () => {
    expect(financialMovementLabel('provider_specific_internal_action')).toBe('Movimiento registrado');
    expect(financialMovementLabel(null)).toBe('Movimiento registrado');
  });
});
