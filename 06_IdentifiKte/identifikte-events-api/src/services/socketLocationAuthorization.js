const db = require('../config/database');
const auth = require('../middleware/auth');
const featureEntitlementService = require('./billing/featureEntitlementService');

const deny = (error) => ({ allowed: false, error });

/**
 * Authorizes a socket location update using server-side socket/user state.
 * The eventId in the payload is only accepted as a consistency check; it is
 * never used to select the target event.
 */
const authorizeSocketLocationUpdate = async ({ user, socketEventId, payloadEventId }) => {
  if (user?.role !== 'staff') return deny('FORBIDDEN');
  if (!socketEventId) return deny('EVENT_REQUIRED');
  if (payloadEventId && payloadEventId !== socketEventId) return deny('FORBIDDEN');

  const eventResult = await db.query(
    'SELECT id, organization_id FROM events WHERE id = $1 LIMIT 1',
    [socketEventId]
  );
  const event = eventResult.rows[0];

  if (!event || !user.organizationId || String(event.organization_id) !== String(user.organizationId)) {
    return deny('FORBIDDEN');
  }

  // Resolve staff membership on every update so revocation takes effect
  // without requiring a socket reconnect.
  const access = await auth.resolveEventAccess(user, socketEventId);
  if (!access.allowed || access.scope !== 'staff') return deny('FORBIDDEN');
  if (!auth.hasPermission(access.permissions, auth.PERMISSIONS.LOCATION_UPDATE)) return deny('FORBIDDEN');

  const gpsEnabled = await featureEntitlementService.hasFeature(event.organization_id, socketEventId, 'GPS_TRACKING');
  if (!gpsEnabled) return { allowed: false, error: 'FEATURE_NOT_AVAILABLE', feature: 'GPS_TRACKING' };

  return {
    allowed: true,
    eventId: socketEventId,
    organizationId: event.organization_id,
    staffId: access.staffId,
    access,
  };
};

module.exports = { authorizeSocketLocationUpdate };
