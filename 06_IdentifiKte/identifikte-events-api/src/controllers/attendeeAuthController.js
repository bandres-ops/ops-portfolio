const bcrypt = require('bcryptjs');
const db = require('../config/database');
const AttendeeRepository = require('../repositories/AttendeeRepository');
const { AppError } = require('../middleware/errorHandler');
const { attendeeRefreshCookieOptions } = require('../config/refreshCookieOptions');
const {
  loginSession,
  refreshSession,
  logoutSession,
  revokeAllSessionsForAttendee,
  revokeSessionFamily,
  REFRESH_TOKEN_TTL_SECONDS,
} = require('../services/attendeeRefreshSessionStore');

const BCRYPT_ROUNDS = 12;
const REFRESH_COOKIE_NAME = 'identifikte_attendee_refresh_token';


const getRefreshTokenFromRequest = (req) => {
  const isMobile = req.headers['x-client-type'] === 'mobile';
  if (isMobile && req.headers['x-refresh-token']) {
    return req.headers['x-refresh-token'];
  }

  const cookies = (req.headers?.cookie || '').split(';').reduce((acc, part) => {
    const [rawName, ...rawValueParts] = part.trim().split('=');
    if (!rawName) return acc;
    acc[rawName] = decodeURIComponent(rawValueParts.join('='));
    return acc;
  }, {});
  // Refresh token must come exclusively from the HttpOnly cookie for web.
  // For mobile, it can come from the x-refresh-token header.
  return cookies[REFRESH_COOKIE_NAME] || null;
};

const setRefreshCookie = (res, refreshToken) => {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...attendeeRefreshCookieOptions,
    expires: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
  });
};

const clearRefreshCookie = (res) => {
  res.clearCookie(REFRESH_COOKIE_NAME, attendeeRefreshCookieOptions);
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      throw new AppError('Email y contraseña son requeridos', 400, 'MISSING_FIELDS');
    }

    const result = await db.query(
      `SELECT * FROM attendees WHERE email = $1 LIMIT 1`,
      [email.toLowerCase().trim()]
    );
    const attendee = result.rows[0];

    if (!attendee) {
      throw new AppError('Email o contraseña incorrecta', 401, 'INVALID_CREDENTIALS');
    }

    const isValid = await bcrypt.compare(password, attendee.password_hash);
    if (!isValid) {
      throw new AppError('Email o contraseña incorrecta', 401, 'INVALID_CREDENTIALS');
    }

    const tokens = await loginSession(attendee, req);
    setRefreshCookie(res, tokens.refreshToken);

    const isMobile = req.headers['x-client-type'] === 'mobile';

    res.json({
      success: true,
      data: {
        user: {
          id: attendee.id,
          email: attendee.email,
          fullName: attendee.full_name,
          role: 'attendee',
        },
        accessToken: tokens.accessToken,
        tokens: {
          accessToken: tokens.accessToken,
          ...(isMobile && { refreshToken: tokens.refreshToken })
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

const refresh = async (req, res, next) => {
  try {
    const refreshToken = getRefreshTokenFromRequest(req);
    if (!refreshToken) {
      throw new AppError('Refresh token requerido', 401, 'MISSING_REFRESH_TOKEN');
    }

    const jwt = require('jsonwebtoken');
    const { JWT_REFRESH_SECRET } = require('../config/env');
    let decoded;
    try {
      decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET, { algorithms: ['HS256'] });
    } catch {
      throw new AppError('Refresh token invalido o expirado', 401, 'INVALID_REFRESH_TOKEN');
    }

    const result = await db.query(
      `SELECT * FROM attendees WHERE id = $1 LIMIT 1`,
      [decoded.id]
    );
    const attendee = result.rows[0];
    
    if (!attendee) {
      throw new AppError('Refresh token invalido', 401, 'INVALID_REFRESH_TOKEN');
    }

    const tokens = await refreshSession({ attendee, refreshToken, decoded, req });
    setRefreshCookie(res, tokens.refreshToken);

    const isMobile = req.headers['x-client-type'] === 'mobile';

    res.json({
      success: true,
      data: {
        user: {
          id: attendee.id,
          email: attendee.email,
          fullName: attendee.full_name,
          role: 'attendee',
        },
        accessToken: tokens.accessToken,
        tokens: {
          accessToken: tokens.accessToken,
          ...(isMobile && { refreshToken: tokens.refreshToken })
        },
      },
    });
  } catch (err) {
    clearRefreshCookie(res);
    next(err);
  }
};

const logout = async (req, res, next) => {
  try {
    const refreshToken = getRefreshTokenFromRequest(req);
    const authHeader = req.headers.authorization;
    const accessToken = authHeader && authHeader.split(' ')[1];

    if (!accessToken && !refreshToken) {
      return res.status(200).json({ success: true, message: 'Already logged out' });
    }

    await logoutSession({ accessToken, refreshToken, req });
    clearRefreshCookie(res);

    res.json({ success: true, message: 'Sesión cerrada correctamente' });
  } catch (err) {
    clearRefreshCookie(res);
    next(err);
  }
};

const getSessions = async (req, res, next) => {
  try {
    const attendeeId = req.user.id;
    const result = await db.query(
      `SELECT id, created_ip, created_user_agent, last_used_at, last_ip, last_user_agent, expires_at, created_at, family_id
       FROM attendee_refresh_sessions
       WHERE attendee_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
       ORDER BY last_used_at DESC`,
      [attendeeId]
    );

    const currentSessionFamily = req.user.familyId;

    res.json({
      success: true,
      data: {
        sessions: result.rows.map(s => ({
          ...s,
          isCurrent: s.family_id === currentSessionFamily
        }))
      }
    });
  } catch (err) {
    next(err);
  }
};

const revokeSession = async (req, res, next) => {
  try {
    const attendeeId = req.user.id;
    const { familyId } = req.params;
    
    if (!familyId) {
       throw new AppError('Se requiere ID de sesion', 400, 'BAD_REQUEST');
    }

    const rowCount = await revokeSessionFamily(db.pool, familyId, 'manual_revocation', attendeeId);
    
    if (rowCount === 0) {
      throw new AppError('Sesión no encontrada o ya revocada', 404, 'NOT_FOUND');
    }
    
    res.json({ success: true, message: 'Sesión revocada' });
  } catch (err) {
    next(err);
  }
};

const revokeAllSessions = async (req, res, next) => {
  try {
    const attendeeId = req.user.id;
    await revokeAllSessionsForAttendee(db.pool, attendeeId, 'manual_revocation');
    
    // Also bump token_version so active accessTokens die immediately
    await db.query(
      `UPDATE attendees SET token_version = token_version + 1 WHERE id = $1`,
      [attendeeId]
    );
    
    clearRefreshCookie(res);

    res.json({ success: true, message: 'Todas las sesiones fueron cerradas' });
  } catch (err) {
    next(err);
  }
};

const magicLogin = async (req, res, next) => {
  try {
    const { token } = req.body;
    
    if (!token) {
      throw new AppError('Magic token requerido', 400, 'MISSING_MAGIC_TOKEN');
    }

    const jwt = require('jsonwebtoken');
    const { MAGIC_LINK_SECRET } = require('../config/env');
    
    let decoded;
    try {
      decoded = jwt.verify(token, MAGIC_LINK_SECRET, { algorithms: ['HS256'] });
    } catch {
      throw new AppError('Magic link inválido o expirado', 401, 'INVALID_MAGIC_LINK');
    }
    
    if (!decoded.email || decoded.type !== 'magic_link' || !decoded.jti) {
      throw new AppError('Magic link inválido', 401, 'INVALID_MAGIC_LINK_PAYLOAD');
    }

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');

      // Check if token was already used
      const tokenCheck = await client.query(
        `SELECT jti FROM magic_link_tokens WHERE jti = $1 FOR UPDATE`,
        [decoded.jti]
      );

      if (tokenCheck.rows.length > 0) {
        throw new AppError('Este magic link ya fue utilizado', 401, 'MAGIC_LINK_ALREADY_USED');
      }

      // Mark as used
      const expiresAt = new Date(decoded.exp * 1000);
      await client.query(
        `INSERT INTO magic_link_tokens (jti, expires_at) VALUES ($1, $2)`,
        [decoded.jti, expiresAt]
      );

      const result = await client.query(
        `SELECT * FROM attendees WHERE email = $1 LIMIT 1`,
        [decoded.email.toLowerCase().trim()]
      );
      const attendee = result.rows[0];

      if (!attendee) {
        throw new AppError('Cuenta de asistente no encontrada', 404, 'ATTENDEE_NOT_FOUND');
      }

      const tokens = await loginSession(attendee, req);
      setRefreshCookie(res, tokens.refreshToken);

      await client.query('COMMIT');
      
      const isMobile = req.headers['x-client-type'] === 'mobile';
      
      res.json({
        success: true,
        data: {
          user: {
            id: attendee.id,
            email: attendee.email,
            fullName: attendee.full_name,
            role: 'attendee',
          },
          accessToken: tokens.accessToken,
          tokens: {
            accessToken: tokens.accessToken,
            ...(isMobile && { refreshToken: tokens.refreshToken })
          },
        },
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err; // throw to outer try-catch
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
};

module.exports = {
  login,
  refresh,
  logout,
  getSessions,
  revokeSession,
  revokeAllSessions,
  magicLogin
};


