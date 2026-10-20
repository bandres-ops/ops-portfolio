import { describe, expect, it } from 'vitest';

const { getOAuthSessionFamilyId } = require('../../src/controllers/oauthController');

describe('Mercado Pago OAuth session binding', () => {
  it('uses the stable refresh-token family instead of the rotating access-token SID', () => {
    expect(getOAuthSessionFamilyId({ familyId: 'stable-family', sid: 'rotated-sid' })).toBe('stable-family');
  });

  it('preserves compatibility when older sessions do not include a family ID', () => {
    expect(getOAuthSessionFamilyId({ sid: 'legacy-sid' })).toBe('legacy-sid');
    expect(getOAuthSessionFamilyId({})).toBeNull();
  });
});
