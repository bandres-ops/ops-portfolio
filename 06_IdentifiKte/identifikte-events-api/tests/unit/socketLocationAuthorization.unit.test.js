import { describe, expect, it, vi, beforeEach } from 'vitest';
import { authorizeSocketLocationUpdate } from '../../src/services/socketLocationAuthorization';
const db = require('../../src/config/database');

const auth = require('../../src/middleware/auth');
const featureEntitlementService = require('../../src/services/billing/featureEntitlementService');

describe('Socket location authorization', () => {
  const user = { id: 'staff-a', role: 'staff', organizationId: 'org-a' };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(db, 'query').mockResolvedValue({ rows: [{ id: 'event-a', organization_id: 'org-a' }] });
    vi.spyOn(auth, 'resolveEventAccess').mockResolvedValue({
      allowed: true,
      scope: 'staff',
      staffId: 'staff-membership-a',
      permissions: { 'location.update': true },
    });
    vi.spyOn(auth, 'hasPermission').mockImplementation((permissions, permission) => Boolean(permissions?.[permission]));
    vi.spyOn(featureEntitlementService, 'hasFeature').mockResolvedValue(true);
  });

  it('allows an authorized Pro-style socket update', async () => {
    const result = await authorizeSocketLocationUpdate({ user, socketEventId: 'event-a' });
    expect(result.allowed).toBe(true);
    expect(result.staffId).toBe('staff-membership-a');
    expect(featureEntitlementService.hasFeature).toHaveBeenCalledWith('org-a', 'event-a', 'GPS_TRACKING');
  });

  it('rejects a staff member without location permission', async () => {
    auth.resolveEventAccess.mockResolvedValueOnce({ allowed: true, scope: 'staff', staffId: 'staff-a', permissions: {} });
    const result = await authorizeSocketLocationUpdate({ user, socketEventId: 'event-a' });
    expect(result).toEqual({ allowed: false, error: 'FORBIDDEN' });
    expect(featureEntitlementService.hasFeature).not.toHaveBeenCalled();
  });

  it('rejects a tenant-mismatched event and never resolves its feature', async () => {
    db.query.mockResolvedValueOnce({ rows: [{ id: 'event-b', organization_id: 'org-b' }] });
    const result = await authorizeSocketLocationUpdate({ user, socketEventId: 'event-b' });
    expect(result).toEqual({ allowed: false, error: 'FORBIDDEN' });
    expect(auth.resolveEventAccess).not.toHaveBeenCalled();
    expect(featureEntitlementService.hasFeature).not.toHaveBeenCalled();
  });

  it('rejects Standard-style sockets when GPS_TRACKING is disabled', async () => {
    featureEntitlementService.hasFeature.mockResolvedValueOnce(false);
    const result = await authorizeSocketLocationUpdate({ user, socketEventId: 'event-a' });
    expect(result).toEqual({ allowed: false, error: 'FEATURE_NOT_AVAILABLE', feature: 'GPS_TRACKING' });
  });
});
