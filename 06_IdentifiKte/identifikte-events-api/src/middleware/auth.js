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
  const { id: userId, role, eventId: tokenEventId } = req.user;

  if (role === 'superadmin') return next();

  if (role === 'admin') {
    if (tokenEventId === eventId) return next();
    return res.status(403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: 'No tenés acceso a este evento' },
    });
  }

  if (role === 'staff') {
    try {
      const result = await db.query(
        `SELECT id FROM staff WHERE event_id = $1 AND user_id = $2 AND status = 'active'`,
        [eventId, userId]
      );
      if (result.rows.length > 0) return next();
    } catch (err) {
      return res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: 'Error interno' } });
    }
  }

  return res.status(403).json({
    success: false,
    error: { code: 'FORBIDDEN', message: 'Acceso denegado' },
  });
};

module.exports = { requireAuth, requireRole, requireEventAccess };
