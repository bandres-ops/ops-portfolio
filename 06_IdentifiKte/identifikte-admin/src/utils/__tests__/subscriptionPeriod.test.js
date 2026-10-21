import { describe, expect, it } from 'vitest';
import { getSubscriptionPeriodDisplay } from '../subscriptionPeriod';

describe('subscription period display', () => {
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
