import { describe, expect, it } from 'vitest';

const {
  normalizeEmail,
  toOwnership,
  isCurrentHolder,
} = require('../../src/services/registrationOwnershipService');

describe('registration ownership semantics', () => {
  it('keeps original purchaser and current holder distinct', () => {
    const ownership = toOwnership({
      id: 'registration-1',
      original_purchaser_email: 'JUAN@example.com',
      email: 'maria@example.com',
    });

    expect(ownership).toEqual({
      registrationId: 'registration-1',
      originalPurchaserEmail: 'juan@example.com',
      currentHolderEmail: 'maria@example.com',
    });
    expect(isCurrentHolder(ownership, 'MARIA@example.com')).toBe(true);
    expect(isCurrentHolder(ownership, 'juan@example.com')).toBe(false);
  });

  it('supports registrations without a payment buyer', () => {
    const ownership = toOwnership({
      id: 'registration-free',
      original_purchaser_email: null,
      email: 'holder@example.com',
    });

    expect(ownership.originalPurchaserEmail).toBeNull();
    expect(ownership.currentHolderEmail).toBe('holder@example.com');
  });

  it('normalizes holder email comparisons consistently', () => {
    expect(normalizeEmail('  Holder@Example.com ')).toBe('holder@example.com');
  });
});
