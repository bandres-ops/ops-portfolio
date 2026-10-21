import { describe, expect, it } from 'vitest';
import { getEventPaymentMethodLabel } from '../eventPaymentSettings';

describe('event payment method labels', () => {
  it('describes event enablement without claiming the organization account is connected', () => {
    expect(getEventPaymentMethodLabel(true)).toBe('Habilitado en este evento');
    expect(getEventPaymentMethodLabel(false)).toBe('Deshabilitado en este evento');
  });
});
