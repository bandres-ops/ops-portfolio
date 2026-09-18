import { describe, it, expect } from 'vitest';
import { canUseCashless, canUseEventSection, getLandingRoute } from './access';
describe('independent staff section permissions', () => {
  const staff = (permissions) => ({ role: 'staff', accessScope: 'staff', eventId: 7, permissions });
  it('does not grant commerce through form access', () => {
    expect(canUseCashless(staff({'event.form.manage': true}))).toBe(false);
    expect(canUseCashless(staff({'event.form.manage': true, 'cashless.access': false}))).toBe(false);
    expect(canUseCashless(staff({'cashless.access': true}))).toBe(true);
  });
  it('keeps audit independent from staff and forms', () => {
    expect(canUseEventSection(staff({'staff.read': true}), 'audit.read')).toBe(false);
    expect(canUseEventSection(staff({'audit.read': true}), 'audit.read')).toBe(true);
    expect(canUseEventSection(staff({'audit.read': true}), 'event.form.manage')).toBe(false);
    expect(canUseEventSection(staff({'event.form.manage': false}), 'event.form.manage')).toBe(false);
  });
  it('lands in an authorized section for audit-only and commerce-only staff', () => {
    expect(getLandingRoute(staff({'audit.read': true}))).toBe('/event/7/audit');
    expect(getLandingRoute(staff({'cashless.access': true}))).toBe('/event/7/cashless');
  });
  it('preserves administrator commerce access', () => {
    for (const accessScope of ['admin', 'owner', 'superadmin']) expect(canUseCashless({accessScope})).toBe(true);
  });
});
