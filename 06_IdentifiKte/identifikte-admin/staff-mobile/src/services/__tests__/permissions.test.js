import { describe, expect, it } from 'vitest';
import { hasEffectivePermission } from '../permissions';

describe('staff mobile incident permissions', () => {
  it('shows access only for effective incident permissions', () => {
    expect(hasEffectivePermission({ 'incident.view': true }, 'incident.view')).toBe(true);
    expect(hasEffectivePermission({ 'incident.create': true }, 'incident.view')).toBe(false);
    expect(hasEffectivePermission({ 'incident.*': true }, 'incident.create')).toBe(true);
    expect(hasEffectivePermission({ '*': true }, 'incident.resolve')).toBe(true);
  });
});
