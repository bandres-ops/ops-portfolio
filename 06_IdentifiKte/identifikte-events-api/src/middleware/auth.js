const jwt = require('jsonwebtoken');
const db = require('../config/database');

const requireAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      error: { code: 'NO_TOKEN', message: 'Token de acceso requerido' },
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: { code: 'INVALID_TOKEN', message: 'Token inválido o expirado' },
    });
  }
};

const resolveEventAccess = async (user, eventId) => {
  if (!user || !eventId) {
    return { allowed: false, reason: 'MISSING_CONTEXT' };
  }

  if (user.role === 'superadmin') {
    return { allowed: true, scope: 'superadmin', eventId };
  }

  if (user.role === 'admin') {
    const result = await db.query(
      `SELECT id
       FROM events
       WHERE id = $1 AND admin_id = $2
       LIMIT 1`,
      [eventId, user.id]
    );

    if (result.rows.length > 0) {
      return { allowed: true, scope: 'admin', eventId };
    }
    return { allowed: false, reason: 'EVENT_FORBIDDEN' };
  }

  if (user.role === 'staff') {
    const result = await db.query(
      `SELECT id, permissions
       FROM staff
       WHERE event_id = $1 AND user_id = $2 AND status = 'active'
       LIMIT 1`,
      [eventId, user.id]
    );

    if (result.rows.length > 0) {
      const staff = result.rows[0];
      return {
        allowed: true,
        scope: 'staff',
        eventId,
        staffId: staff.id,
        permissions: staff.permissions || {},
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
      error: { code: 'FORBIDDEN', message: 'No tenés permisos para esta acción' },
    });
  }
  next();
};

const requireEventAccess = async (req, res, next) => {
  const { eventId } = req.params;
  try {
    const access = await resolveEventAccess(req.user, eventId);
    if (access.allowed) {
      req.eventAccess = access;
      return next();
    }
  } catch (err) {
    return res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: 'Error interno' } });
  }

  return res.status(403).json({
    success: false,
    error: { code: 'FORBIDDEN', message: 'Acceso denegado' },
  });
};

module.exports = { requireAuth, requireRole, requireEventAccess, resolveEventAccess };
