const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { refreshCookieOptions } = require('../config/refreshCookieOptions');
const {
  loginSession,
  refreshSession,
  logoutSession,
  REFRESH_TOKEN_TTL_SECONDS,
} = require('../services/refreshSessionStore');

const BCRYPT_ROUNDS = 12;
const REFRESH_COOKIE_NAME = 'identifikte_refresh_token';

const isBcryptHash = (stored) => typeof stored === 'string' && stored.startsWith('$2');
const getScopedEventId = (user) => user.staff_event_id || user.admin_event_id || null;

const parseCookies = (cookieHeader = '') =>
  cookieHeader.split(';').reduce((acc, part) => {
    const [rawName, ...rawValueParts] = part.trim().split('=');
    if (!rawName) return acc;
    const rawValue = rawValueParts.join('=');
    if (!rawValue) return acc;
    acc[rawName] = decodeURIComponent(rawValue);
    return acc;
  }, {});

const getRefreshTokenFromRequest = (req) => {
  const cookies = parseCookies(req.headers?.cookie || '');
  return cookies[REFRESH_COOKIE_NAME] || req.body?.refreshToken || null;
};

const setRefreshCookie = (res, refreshToken) => {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...refreshCookieOptions,
    expires: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
  });
};

const clearRefreshCookie = (res) => {
  res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions);
};

const fetchSessionUserByEmail = async (email) => {
  const result = await db.query(
    `SELECT u.*,
      (SELECT s.event_id
       FROM staff s
       WHERE s.user_id = u.id AND s.status = 'active'
       ORDER BY s.created_at DESC
       LIMIT 1) AS staff_event_id,
      (SELECT e.id
       FROM events e
       WHERE e.admin_id = u.id
       ORDER BY e.created_at DESC
       LIMIT 1) AS admin_event_id
     FROM users u
     WHERE u.email = $1 AND u.status = 'active'
     LIMIT 1`,
    [email.toLowerCase()]
  );

  return result.rows[0];
};

const fetchSessionUserById = async (id) => {
  const result = await db.query(
    `SELECT u.*,
      (SELECT s.event_id
       FROM staff s
       WHERE s.user_id = u.id AND s.status = 'active'
       ORDER BY s.created_at DESC
       LIMIT 1) AS staff_event_id,
      (SELECT e.id
       FROM events e
       WHERE e.admin_id = u.id
       ORDER BY e.created_at DESC
       LIMIT 1) AS admin_event_id
     FROM users u
     WHERE u.id = $1 AND u.status = 'active'
     LIMIT 1`,
    [id]
  );

  return result.rows[0];
};

// Adaptive password hashing with bcryptjs.
const hashPassword = async (password) => {
  const salt = await bcrypt.genSalt(BCRYPT_ROUNDS);
  return bcrypt.hash(password, salt);
};

const verifyPassword = async (password, stored) => {
  if (!stored) {
    return { valid: false, needsRehash: false };
  }

  if (isBcryptHash(stored)) {
    return {
      valid: await bcrypt.compare(password, stored),
      needsRehash: false,
    };
  }

  // Legacy support for existing HMAC-SHA256 hashes stored as "salt:hash".
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) {
    return { valid: false, needsRehash: false };
  }

  const inputHash = crypto.createHmac('sha256', salt).update(password).digest('hex');
  const valid = inputHash === hash;

  return {
    valid,
    needsRehash: valid,
  };
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      throw new AppError('Email y contrasena son requeridos', 400, 'MISSING_FIELDS');
    }

    // Buscar usuario
    const user = await fetchSessionUserByEmail(email);
    if (!user) {
      throw new AppError('Email o contrasena incorrecta', 401, 'INVALID_CREDENTIALS');
    }

    const passwordCheck = await verifyPassword(password, user.password_hash);
    if (!passwordCheck.valid) {
      throw new AppError('Email o contrasena incorrecta', 401, 'INVALID_CREDENTIALS');
    }

    // Rehash legacy passwords on successful login.
    if (passwordCheck.needsRehash) {
      const passwordHash = await hashPassword(password);
      await db.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [passwordHash, user.id]);
    }

    // Update last login
    await db.query(`UPDATE users SET last_login = NOW() WHERE id = $1`, [user.id]);

    const tokens = await loginSession(user, req);
    setRefreshCookie(res, tokens.refreshToken);

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          role: user.role,
          eventId: getScopedEventId(user),
        },
        accessToken: tokens.accessToken,
        tokens: {
          accessToken: tokens.accessToken,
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
    if (!refreshToken) throw new AppError('Refresh token requerido', 400, 'MISSING_TOKEN');

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    } catch {
      throw new AppError('Refresh token invalido o expirado', 401, 'INVALID_REFRESH_TOKEN');
    }

    const user = await fetchSessionUserById(decoded.id);
    if (!user) throw new AppError('Usuario no encontrado', 401, 'USER_NOT_FOUND');

    const tokens = await refreshSession({ user, refreshToken, decoded, req });
    setRefreshCookie(res, tokens.refreshToken);

    res.json({
      success: true,
      data: {
        accessToken: tokens.accessToken,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          role: user.role,
          eventId: getScopedEventId(user),
        },
        expiresIn: tokens.expiresIn,
        refreshExpiresIn: tokens.refreshExpiresIn,
        tokens: {
          accessToken: tokens.accessToken,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

const extractBearerToken = (header) => {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme === 'Bearer' ? token : null;
};

const logout = async (req, res, next) => {
  try {
    const accessToken = extractBearerToken(req.headers.authorization);
    const refreshToken = getRefreshTokenFromRequest(req);
    const result = await logoutSession({ accessToken, refreshToken, req });
    clearRefreshCookie(res);
    res.json({ success: true, message: result.message });
  } catch (err) {
    next(err);
  }
};

// Utility for creating the first superadmin (CLI / migration helper)
const createUser = async ({ email, password, fullName, role }) => {
  const passwordHash = await hashPassword(password);
  const result = await db.query(
    `INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, $4) RETURNING id, email, full_name, role`,
    [email.toLowerCase(), passwordHash, fullName, role]
  );
  return result.rows[0];
};

module.exports = { login, refresh, logout, createUser, hashPassword };
