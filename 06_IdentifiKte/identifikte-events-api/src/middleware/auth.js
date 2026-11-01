const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { JWT_SECRET } = require('../config/env');
const { Sentry } = require('../config/sentry');
const { logger } = require('../config/logger');
const { runWithGlobalContext } = require('./tenantContext');

const PERMISSIONS = {
  REGISTRATIONS_READ: 'registrations.read',
  REGISTRATIONS_UPDATE: 'registrations.update',
  REGISTRATIONS_MARK_PAID: 'registrations.mark_paid',
  REGISTRATIONS_MANUAL_CREATE: 'registrations.manual_create',
  REGISTRATIONS_CANCEL: 'registrations.cancel',
  EVENT_STATS_READ: 'event.stats.read',
  AUDIT_READ: 'audit.read',
  STAFF_READ: 'staff.read',
  STAFF_CREATE: 'staff.create',
  STAFF_UPDATE: 'staff.update',
  STAFF_DELETE: 'staff.delete',
  LOCATION_UPDATE: 'location.update',
  LOCATION_READ: 'location.read',
  INCIDENT_VIEW: 'incident.view',
  INCIDENT_CREATE: 'incident.create',
  INCIDENT_UPDATE_OWN: 'incident.update_own',
  INCIDENT_CHANGE_SEVERITY: 'incident.change_severity',
  INCIDENT_ASSIGN: 'incident.assign',
  INCIDENT_RESOLVE: 'incident.resolve',
  EVENT_FORM_MANAGE: 'event.form.manage',
  CASHLESS_ACCESS: 'cashless.access',
  SUPERADMIN_STATS_READ: 'superadmin.stats.read',
  SUPERADMIN_EVENTS_READ: 'superadmin.events.read',
  SUPERADMIN_EVENTS_CREATE: 'superadmin.events.create',
  SUPERADMIN_EVENTS_UPDATE: 'superadmin.events.update',
  SUPERADMIN_EVENTS_ARCHIVE: 'superadmin.events.archive',
  SCANNER_ACCESS: 'scanner.access',
  MEDICAL_DATA_READ: 'medical.data.read',
};

const ROLE_DEFAULT_PERMISSIONS = {
  kiosk: {
    [PERMISSIONS.REGISTRATIONS_READ]: true,
    [PERMISSIONS.EVENT_STATS_READ]: true,
  },
  checker: {
    [PERMISSIONS.REGISTRATIONS_READ]: true,
    [PERMISSIONS.REGISTRATIONS_UPDATE]: true,
    [PERMISSIONS.REGISTRATIONS_MARK_PAID]: true,
    [PERMISSIONS.LOCATION_UPDATE]: true,
    [PERMISSIONS.SCANNER_ACCESS]: true,
    [PERMISSIONS.INCIDENT_VIEW]: true,
    [PERMISSIONS.INCIDENT_CREATE]: true,
    [PERMISSIONS.INCIDENT_UPDATE_OWN]: true,
  },
  lead: {
    [PERMISSIONS.REGISTRATIONS_READ]: true,
    [PERMISSIONS.REGISTRATIONS_UPDATE]: true,
    [PERMISSIONS.REGISTRATIONS_MARK_PAID]: true,
    [PERMISSIONS.REGISTRATIONS_CANCEL]: true,
    [PERMISSIONS.EVENT_STATS_READ]: true,
    [PERMISSIONS.STAFF_READ]: true,
    [PERMISSIONS.EVENT_FORM_MANAGE]: true,
    [PERMISSIONS.LOCATION_UPDATE]: true,
    [PERMISSIONS.LOCATION_READ]: true,
    [PERMISSIONS.SCANNER_ACCESS]: true,
    [PERMISSIONS.INCIDENT_VIEW]: true,
    [PERMISSIONS.INCIDENT_CREATE]: true,
    [PERMISSIONS.INCIDENT_UPDATE_OWN]: true,
    [PERMISSIONS.INCIDENT_RESOLVE]: true,
  },
  coordinator: {
    [PERMISSIONS.REGISTRATIONS_READ]: true,
    [PERMISSIONS.REGISTRATIONS_UPDATE]: true,
    [PERMISSIONS.REGISTRATIONS_MARK_PAID]: true,
    [PERMISSIONS.REGISTRATIONS_CANCEL]: true,
    [PERMISSIONS.EVENT_STATS_READ]: true,
    [PERMISSIONS.STAFF_READ]: true,
    [PERMISSIONS.STAFF_CREATE]: true,
    [PERMISSIONS.STAFF_UPDATE]: true,
    [PERMISSIONS.STAFF_DELETE]: true,
    [PERMISSIONS.EVENT_FORM_MANAGE]: true,
    [PERMISSIONS.LOCATION_UPDATE]: true,
    [PERMISSIONS.LOCATION_READ]: true,
    [PERMISSIONS.SCANNER_ACCESS]: true,
    [PERMISSIONS.INCIDENT_VIEW]: true,
    [PERMISSIONS.INCIDENT_CREATE]: true,
    [PERMISSIONS.INCIDENT_UPDATE_OWN]: true,
    [PERMISSIONS.INCIDENT_CHANGE_SEVERITY]: true,
    [PERMISSIONS.INCIDENT_ASSIGN]: true,
    [PERMISSIONS.INCIDENT_RESOLVE]: true,
  },
};

const EVENT_PERMISSION_KEYS = [
  PERMISSIONS.AUDIT_READ,
  PERMISSIONS.CASHLESS_ACCESS,
  PERMISSIONS.REGISTRATIONS_READ,
  PERMISSIONS.REGISTRATIONS_UPDATE,
  PERMISSIONS.REGISTRATIONS_MARK_PAID,
  PERMISSIONS.REGISTRATIONS_MANUAL_CREATE,
  PERMISSIONS.REGISTRATIONS_CANCEL,
  PERMISSIONS.EVENT_STATS_READ,
  PERMISSIONS.STAFF_READ,
  PERMISSIONS.STAFF_CREATE,
  PERMISSIONS.STAFF_UPDATE,
  PERMISSIONS.STAFF_DELETE,
  PERMISSIONS.EVENT_FORM_MANAGE,
  PERMISSIONS.LOCATION_UPDATE,
  PERMISSIONS.LOCATION_READ,
  PERMISSIONS.INCIDENT_VIEW,
  PERMISSIONS.INCIDENT_CREATE,
  PERMISSIONS.INCIDENT_UPDATE_OWN,
  PERMISSIONS.INCIDENT_CHANGE_SEVERITY,
  PERMISSIONS.INCIDENT_ASSIGN,
  PERMISSIONS.INCIDENT_RESOLVE,
  PERMISSIONS.SCANNER_ACCESS,
  PERMISSIONS.MEDICAL_DATA_READ,
];

const mergePermissions = (...permissionSets) =>
  permissionSets.reduce((acc, set) => {
    if (!set || typeof set !== 'object') return acc;

    for (const [permission, allowed] of Object.entries(set)) {
      acc[permission] = Boolean(allowed);
    }

    return acc;
  }, {});

const buildEventPermissions = (...permissionSets) => {
  const merged = mergePermissions(...permissionSets);
  const registrationsUpdate = Boolean(
    merged[PERMISSIONS.REGISTRATIONS_UPDATE]
      || merged[PERMISSIONS.REGISTRATIONS_MARK_PAID]
      || merged[PERMISSIONS.REGISTRATIONS_CANCEL]
  );

  return EVENT_PERMISSION_KEYS.reduce((acc, permission) => {
    if (permission === PERMISSIONS.REGISTRATIONS_UPDATE) {
      acc[permission] = registrationsUpdate;
      return acc;
    }
    acc[permission] = Boolean(merged[permission]);
    return acc;
  }, {});
};

const PERMISSION_ALIASES = {
  [PERMISSIONS.REGISTRATIONS_UPDATE]: [
    PERMISSIONS.REGISTRATIONS_MARK_PAID,
    PERMISSIONS.REGISTRATIONS_CANCEL,
  ],
};

const hasPermission = (permissions, requiredPermission) => {
  if (!permissions || !requiredPermission) return false;
  if (permissions['*']) return true;
  if (permissions[requiredPermission]) return true;

  const aliases = PERMISSION_ALIASES[requiredPermission] || [];
  if (aliases.some((permission) => permissions[permission])) return true;

  const [domain] = requiredPermission.split('.');
  return Boolean(permissions[`${domain}.*`]);
};

const createAuthError = (code, message) => {
  const error = new Error(message);
  error.code = code;
  error.statusCode = 401;
  return error;
};

const verifyAccessToken = async (token) => {
  if (!token) {
    throw createAuthError('NO_TOKEN', 'Token de acceso requerido');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'], issuer: 'identifikte-api', audience: 'identifikte-admin' });
  } catch {
    throw createAuthError('INVALID_TOKEN', 'Token invalido o expirado');
  }

  let user;
  await runWithGlobalContext({ actor: { type: 'system_auth' }, reason: 'resolve-admin-access-token' }, async () => {
    const userResult = await db.query(
      `SELECT id, email, role, status, token_version, organization_id FROM users WHERE id = $1 LIMIT 1`,
      [decoded.id]
    );
    user = userResult.rows[0];
  });
  if (!user || user.status !== 'active') {
    throw createAuthError('INVALID_TOKEN', 'Token invalido o expirado');
  }

  const tokenVersion = Number(decoded.tokenVersion ?? 0);
  if (tokenVersion !== Number(user.token_version || 0)) {
    throw createAuthError('INVALID_TOKEN', 'Token invalido o expirado');
  }

  if (decoded.sid) {
    let session;
    await runWithGlobalContext({ actor: { type: 'system_auth' }, reason: 'resolve-refresh-session' }, async () => {
      const sessionResult = await db.query(
        `SELECT user_id, revoked_at, expires_at FROM auth_refresh_sessions WHERE jti = $1 LIMIT 1`,
        [decoded.sid]
      );
      session = sessionResult.rows[0];
    });
    
    const now = Date.now();

    if (
      !session ||
      session.user_id !== user.id ||
      session.revoked_at ||
      (session.expires_at && new Date(session.expires_at).getTime() <= now)
    ) {
      throw createAuthError('INVALID_TOKEN', 'Token invalido o expirado');
    }
  }

  return {
    ...decoded,
    id: user.id,
    email: user.email,
    role: user.role,
    tokenVersion: user.token_version,
    organizationId: user.organization_id,
  };
};

const requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  try {
    req.user = await verifyAccessToken(token);
    if (Sentry && typeof Sentry.setUser === 'function') {
      Sentry.setUser({ id: req.user.id, role: req.user.role });
    }

    const isGlobalUser = req.user.role === 'superadmin' || req.user.role === 'saas_owner';
    const context = isGlobalUser
      ? {
        scope: 'global',
        isSuperadmin: true,
        globalAuthorization: true,
        actor: { role: req.user.role, id: req.user.id },
        reason: 'authenticated-superadmin-request',
      }
      : {
        scope: 'tenant',
        organizationId: req.user.organizationId || null,
        isSuperadmin: false,
        globalAuthorization: false,
      };

    return require('./tenantContext').tenantStore.run(context, () => {
      next();
    });
  } catch (err) {
    if (err.statusCode === 401) {
      return res.status(401).json({
        success: false,
        error: { code: err.code || 'INVALID_TOKEN', message: err.message || 'Token invalido o expirado' },
      });
    }
    return next(err);
  }
};

const resolveEventAccess = async (user, eventId, client = db) => {
  if (!user || !eventId) {
    return { allowed: false, reason: 'MISSING_CONTEXT' };
  }

  if (user.role === 'superadmin' || user.role === 'saas_owner') {
    const eventResult = await client.query(`SELECT organization_id FROM events WHERE id=$1 LIMIT 1`, [eventId]);
    return { allowed: true, scope: 'superadmin', eventId, organizationId: eventResult.rows[0]?.organization_id || null, permissions: { '*': true } };
  }

  if (user.role === 'owner') {
    const result = await client.query(
      `SELECT id, organization_id FROM events WHERE id = $1 AND organization_id = $2 LIMIT 1`,
      [eventId, user.organizationId]
    );
    if (result.rows.length > 0) {
      return { allowed: true, scope: 'owner', eventId, organizationId: result.rows[0].organization_id, permissions: { '*': true } };
    }
    return { allowed: false, reason: 'EVENT_FORBIDDEN' };
  }

  if (user.role === 'admin') {
    const result = await client.query(
      `SELECT id, organization_id
       FROM events
       WHERE id = $1 AND organization_id = $2
       LIMIT 1`,
      [eventId, user.organizationId]
    );

    if (result.rows.length > 0) {
      return { allowed: true, scope: 'admin', eventId, organizationId: result.rows[0].organization_id, permissions: { '*': true } };
    }
    return { allowed: false, reason: 'EVENT_FORBIDDEN' };
  }

  if (user.role === 'staff') {
    const result = await client.query(
      `SELECT s.id, s.role, s.permissions, e.organization_id
       FROM staff s JOIN events e ON e.id=s.event_id AND e.organization_id=s.organization_id
       WHERE s.event_id = $1 AND s.user_id = $2 AND s.status = 'active'
       LIMIT 1`,
      [eventId, user.id]
    );

    if (result.rows.length > 0) {
      const staff = result.rows[0];
      const defaultPermissions = ROLE_DEFAULT_PERMISSIONS[staff.role] || ROLE_DEFAULT_PERMISSIONS.checker || {};
      const storedPermissions = staff.permissions && typeof staff.permissions === 'object' ? staff.permissions : {};

      return {
        allowed: true,
        scope: 'staff',
        eventId,
        organizationId: staff.organization_id,
        staffId: staff.id,
        staffRole: staff.role || 'checker',
        permissions: buildEventPermissions(defaultPermissions, storedPermissions),
      };
    }
    return { allowed: false, reason: 'EVENT_FORBIDDEN' };
  }

  return { allowed: false, reason: 'EVENT_FORBIDDEN' };
};

const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: 'No tenes permisos para esta accion' },
    });
  }
  next();
};

const requirePermission = (...requiredPermissions) => (req, res, next) => {
  const permissions = req.eventAccess?.permissions || {};
  const permissionsList = requiredPermissions.flat().filter(Boolean);

  if (req.user?.role === 'superadmin' || req.user?.role === 'saas_owner') {
    return next();
  }

  if (req.eventAccess?.scope === 'admin') {
    return next();
  }

  const allowed = permissionsList.some((permission) => hasPermission(permissions, permission));

  if (!allowed) {
    return res.status(403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: 'No tenes permisos para esta accion' },
    });
  }

  next();
};

const requireStaffAccess = (req, res, next) => {
  if (req.user?.role !== 'staff' || req.eventAccess?.scope !== 'staff') {
    return res.status(403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: 'Solo el staff puede usar esta accion' },
    });
  }

  return next();
};

const requireEventAccess = async (req, res, next) => {
  const { eventId } = req.params;
  try {
    const access = await resolveEventAccess(req.user, eventId);
    if (access.allowed) {
      req.eventAccess = access;
      return next();
    }
    logger.warn({ userId: req.user?.id, eventId, reason: access.reason }, 'requireEventAccess DENIED');
  } catch (err) {
    logger.error({ err }, 'requireEventAccess ERROR');
    return next(err);
  }

  return res.status(403).json({
    success: false,
    error: { code: 'FORBIDDEN', message: 'Acceso denegado' },
  });
};

module.exports = {
  PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
  requireAuth,
  requireRole,
  requirePermission,
  requireStaffAccess,
  requireEventAccess,
  resolveEventAccess,
  hasPermission,
  mergePermissions,
  buildEventPermissions,
  EVENT_PERMISSION_KEYS,
  PERMISSION_ALIASES,
  verifyAccessToken,
};
