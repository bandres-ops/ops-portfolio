import { describe, expect, it } from 'vitest';
import { getSubscriptionPeriodDisplay, getSubscriptionStatusLabel } from '../subscriptionPeriod';

describe('subscription period display', () => {
  it('does not label an expired active database record as active', () => {
    const now = Date.parse('2026-10-20T00:00:00Z');
    expect(getSubscriptionStatusLabel({ status: 'active', current_period_end: '2026-10-20T00:00:00Z' }, now)).toBe('Vencido');
    expect(getSubscriptionStatusLabel({ status: 'active', current_period_start: '2026-10-01', current_period_end: '2026-11-01' }, now)).toBe('Activo');
    expect(getSubscriptionStatusLabel({ status: 'active' }, now)).toBe('Vigencia sin verificar');
    expect(getSubscriptionStatusLabel({ status: 'active', current_period_start: '2026-10-25', current_period_end: '2026-11-01' }, now)).toBe('Vigencia sin verificar');
    expect(getSubscriptionStatusLabel({ status: 'cancelled', current_period_end: '2026-11-01' }, now)).toBe('Pendiente');
  });
  it('does not call the period end a future renewal', () => {
    expect(getSubscriptionPeriodDisplay({ current_period_end: '2026-10-01T00:00:00.000Z', status: 'active' }, Date.parse('2026-10-20T00:00:00.000Z'))).toMatchObject({ label: 'Fin del período registrado', hasPassed: true });
  });

  it('labels the end date as access end when cancellation is scheduled', () => {
    expect(getSubscriptionPeriodDisplay({ current_period_end: '2026-12-01T00:00:00.000Z', cancel_at_period_end: true }, Date.parse('2026-10-20T00:00:00.000Z'))).toMatchObject({ label: 'Acceso hasta', hasPassed: false });
  });

  it('leaves malformed or absent period dates unavailable', () => {
    expect(getSubscriptionPeriodDisplay({ current_period_end: 'not-a-date' })).toEqual({ date: null, label: null, hasPassed: false });
    expect(getSubscriptionPeriodDisplay({})).toEqual({ date: null, label: null, hasPassed: false });
  });
});
