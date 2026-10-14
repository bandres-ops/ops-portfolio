const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { JWT_SECRET } = require('../config/env');
const { Sentry } = require('../config/sentry');
const { requireAttendeeContext } = require('../auth/identityContext');

const createAuthError = (code, message) => {
  const error = new Error(message);
  error.code = code;
  error.statusCode = 401;
  return error;
};

const verifyAttendeeAccessToken = async (token) => {
  if (!token) {
    throw createAuthError('NO_TOKEN', 'Token de acceso requerido');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'], issuer: 'identifikte-api', audience: 'identifikte-attendee' });
  } catch {
    throw createAuthError('INVALID_TOKEN', 'Token invalido o expirado');
  }

  if (decoded.role !== 'attendee') {
    throw createAuthError('INVALID_ROLE', 'Rol invalido');
  }

  const result = await db.withPublicQuery(
    `SELECT id, email, token_version FROM attendees WHERE id = $1 LIMIT 1`,
    [decoded.id]
  );
  const attendee = result.rows[0];

  if (!attendee) {
    throw createAuthError('INVALID_TOKEN', 'Asistente no encontrado');
  }

  const tokenVersion = Number(decoded.tokenVersion ?? 0);
  if (tokenVersion !== Number(attendee.token_version || 0)) {
    throw createAuthError('INVALID_TOKEN', 'Token invalido o expirado');
  }

  if (decoded.sid) {
    const sessionResult = await db.withPublicQuery(
      `SELECT attendee_id, revoked_at, expires_at FROM attendee_refresh_sessions WHERE jti = $1 LIMIT 1`,
      [decoded.sid]
    );
    const session = sessionResult.rows[0];
    
    const now = Date.now();

    if (
      !session ||
      session.attendee_id !== attendee.id ||
      session.revoked_at ||
      (session.expires_at && new Date(session.expires_at).getTime() <= now)
    ) {
      throw createAuthError('INVALID_TOKEN', 'Token invalido o expirado');
    }
  }

  return {
    ...decoded,
    email: attendee.email,
    tokenVersion: attendee.token_version,
  };
};

const requireAttendeeAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  try {
    req.attendee = await verifyAttendeeAccessToken(token);
    if (Sentry && typeof Sentry.setUser === 'function') {
      Sentry.setUser({ id: req.attendee.id, role: 'attendee' });
    }
    next();
  } catch (err) {
    return res.status(err.statusCode || 401).json({
      success: false,
      error: { code: err.code || 'INVALID_TOKEN', message: err.message || 'Token invalido o expirado' },
    });
  }
};

module.exports = {
  verifyAttendeeAccessToken,
  requireAttendeeAuth,
  requireAttendeeContext,
};
