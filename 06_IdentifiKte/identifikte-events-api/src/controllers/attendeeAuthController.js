const bcrypt = require('bcryptjs');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { logger } = require('../config/logger');
const { tenantStore } = require('../middleware/tenantContext');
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

    // Background processing
    (async () => tenantStore.run({ scope: 'public' }, async () => {
      const client = await db.pool.connect();
      try {
        const result = await client.query(
          'SELECT id, email, full_name FROM attendees WHERE email = $1 LIMIT 1',
          [email.toLowerCase().trim()]
        );
        const attendee = result.rows[0];

        if (attendee) {
          const crypto = require('crypto');
          const token = crypto.randomBytes(32).toString('hex');
          const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
          const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

          await client.query('BEGIN');
          await client.query(
            `INSERT INTO magic_link_tokens (token_hash, attendee_id, expires_at)
             VALUES ($1, $2, $3)`,
            [tokenHash, attendee.id, expiresAt]
          );
          await client.query('COMMIT');

          const { sendMagicLinkEmail } = require('../services/magicLinkEmail');
          await sendMagicLinkEmail(attendee, token, { queueJob: true, client, correlationId: req.correlationId });
        }
      } catch (err) {
        logger.error({ err }, 'Error background processing magic link request');
      } finally {
        client.release();
      }
    }))();
  } catch (err) {
    next(err);
  }
};

const magicLogin = async (req, res, next) => {
  return tenantStore.run({ scope: 'public' }, async () => {
    const client = await db.pool.connect();
    try {
    const { token } = req.body;
    
    if (!token) {
      throw new AppError('Magic token requerido', 400, 'MISSING_MAGIC_TOKEN');
    }

    const crypto = require('crypto');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    try {
      await client.query('BEGIN');

      // Select for update to prevent race conditions (double spend)
      const tokenResult = await client.query(
      `SELECT token_hash, attendee_id, expires_at 
       FROM magic_link_tokens 
       WHERE token_hash = $1 
       FOR UPDATE`,
      [tokenHash]
    );

    const tokenRow = tokenResult.rows[0];

    // Generic error to avoid distinguishability
    if (!tokenRow) {
      throw new AppError('El enlace mágico es inválido o ya fue utilizado', 401, 'INVALID_MAGIC_LINK');
    }

    if (new Date() > new Date(tokenRow.expires_at)) {
      await client.query(`DELETE FROM magic_link_tokens WHERE token_hash = $1`, [tokenHash]);
      throw new AppError('El enlace mágico ha expirado', 401, 'INVALID_MAGIC_LINK');
    }

    // Delete token to enforce single-use
    await client.query(`DELETE FROM magic_link_tokens WHERE token_hash = $1`, [tokenHash]);

    const result = await client.query(
      `SELECT * FROM attendees WHERE id = $1 LIMIT 1`,
      [tokenRow.attendee_id]
    );
    const attendee = result.rows[0];

    if (!attendee) {
      throw new AppError('Cuenta de asistente no encontrada', 401, 'INVALID_MAGIC_LINK');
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
  });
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

