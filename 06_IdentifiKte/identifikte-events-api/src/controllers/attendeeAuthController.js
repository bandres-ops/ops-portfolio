const bcrypt = require('bcryptjs');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { logger } = require('../config/logger');
const { createPersistedMagicLink } = require('../services/magicLinkService');
const { sendMagicLinkEmail } = require('../services/magicLinkEmail');
const { requireAttendeeContext } = require('../auth/identityContext');
const { attendeeRefreshCookieOptions } = require('../config/refreshCookieOptions');
const {
  loginSession,
  refreshSession,
  logoutSession,
  revokeAllSessionsForAttendee,
  revokeSessionFamily,
  REFRESH_TOKEN_TTL_SECONDS,
} = require('../services/attendeeRefreshSessionStore');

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

    const result = await db.withPublicQuery(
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
      decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET, { algorithms: ['HS256'], issuer: 'identifikte-api', audience: 'identifikte-attendee' });
    } catch {
      throw new AppError('Refresh token invalido o expirado', 401, 'INVALID_REFRESH_TOKEN');
    }

    const result = await db.withPublicQuery(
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
    const attendeeId = requireAttendeeContext(req).id;
    const result = await db.withPublicQuery(
      `SELECT id, created_ip, created_user_agent, last_used_at, last_ip, last_user_agent, expires_at, created_at, family_id
       FROM attendee_refresh_sessions
       WHERE attendee_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
       ORDER BY last_used_at DESC`,
      [attendeeId]
    );

    const currentSessionFamily = requireAttendeeContext(req).familyId;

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
    const attendeeId = requireAttendeeContext(req).id;
    const { familyId } = req.params;
    
    if (!familyId) {
       throw new AppError('Se requiere ID de sesion', 400, 'BAD_REQUEST');
    }

    const rowCount = await db.withPublicTransaction((client) =>
      revokeSessionFamily(client, familyId, 'manual_revocation', attendeeId)
    );
    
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
    const attendeeId = requireAttendeeContext(req).id;
    await db.withPublicTransaction(async (client) => {
      await revokeAllSessionsForAttendee(client, attendeeId, 'manual_revocation');
      // Also bump token_version so active accessTokens die immediately.
      await client.query(
        `UPDATE attendees SET token_version = token_version + 1 WHERE id = $1`,
        [attendeeId]
      );
    });
    
    clearRefreshCookie(res);

    res.json({ success: true, message: 'Todas las sesiones fueron cerradas' });
  } catch (err) {
    next(err);
  }
};

const requestMagicLink = async (req, res, next) => {
  try {
    const { email } = req.body;
    
    // Always return success to prevent user enumeration
    res.json({ success: true, message: 'Si el correo existe, recibirás un enlace mágico' });

    // Keep lookup, hashed token, and outbox enqueue atomic. withPublicTransaction
    // issues BEGIN before the first query and applies the public RLS context.
    void db.withPublicTransaction(async (client) => {
      const result = await client.query(
        'SELECT id, email, full_name FROM attendees WHERE email = $1 LIMIT 1',
        [String(email || '').toLowerCase().trim()]
      );
      const attendee = result.rows[0];
      if (!attendee) return;

      const { token } = await createPersistedMagicLink({ client, attendeeId: attendee.id });
      await sendMagicLinkEmail(attendee, token, {
        queueJob: true,
        client,
        correlationId: req.correlationId,
      });
    }).catch((err) => {
      logger.error({ errorCode: err?.code || 'MAGIC_LINK_REQUEST_FAILED' }, 'Magic link request processing failed');
    });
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

    const crypto = require('crypto');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const tokensAndAttendee = await db.withPublicTransaction(async (client) => {
      // Lock and consume within the same transaction that creates the session.
      const tokenResult = await client.query(
        `SELECT token_hash, attendee_id, expires_at
         FROM magic_link_tokens
         WHERE token_hash = $1
         FOR UPDATE`,
        [tokenHash]
      );
      const tokenRow = tokenResult.rows[0];
      if (!tokenRow || new Date(tokenRow.expires_at).getTime() <= Date.now()) {
        throw new AppError('El enlace mágico es inválido o ha expirado', 401, 'INVALID_MAGIC_LINK');
      }

      const consumed = await client.query(
        `DELETE FROM magic_link_tokens
         WHERE token_hash = $1 AND expires_at > NOW()
         RETURNING attendee_id`,
        [tokenHash]
      );
      if (consumed.rowCount !== 1) {
        throw new AppError('El enlace mágico es inválido o ya fue utilizado', 401, 'INVALID_MAGIC_LINK');
      }

      const result = await client.query('SELECT * FROM attendees WHERE id = $1 LIMIT 1', [tokenRow.attendee_id]);
      const attendee = result.rows[0];
      if (!attendee) throw new AppError('Cuenta de asistente no encontrada', 401, 'INVALID_MAGIC_LINK');

      const sessionTokens = await loginSession(attendee, req, client);
      return { attendee, tokens: sessionTokens };
    });

    const { attendee, tokens } = tokensAndAttendee;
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

module.exports = {
  login,
  refresh,
  logout,
  getSessions,
  revokeSession,
  revokeAllSessions,
  magicLogin,
  requestMagicLink
};
