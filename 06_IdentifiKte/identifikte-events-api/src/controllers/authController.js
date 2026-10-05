const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('../config/database');
const UserRepository = require('../repositories/UserRepository');
const { AppError } = require('../middleware/errorHandler');
const { refreshCookieOptions } = require('../config/refreshCookieOptions');
const { JWT_REFRESH_SECRET } = require('../config/env');
const { queuePasswordResetEmail } = require('../services/passwordResetEmail');
const { queuePasswordChangedEmail } = require('../services/passwordChangedEmail');
const { queueEmailVerificationEmail } = require('../services/emailVerificationEmail');
const { queueEmailChangeNotification } = require('../services/emailChangeEmail');
const { resolveEventAccess } = require('../middleware/auth');
const {
  loginSession,
  refreshSession,
  logoutSession,
  revokeAllSessionsForUser,
  revokeOtherSessionsForUser,
  REFRESH_TOKEN_TTL_SECONDS,
} = require('../services/refreshSessionStore');
const { runWithGlobalContext } = require('../middleware/tenantContext');
const { verifySync } = require('otplib');
const { decryptData } = require('../utils/crypto');
const { JWT_SECRET } = require('../config/env');

const BCRYPT_ROUNDS = 12;
const REFRESH_COOKIE_NAME = 'identifikte_refresh_token';
const PASSWORD_RESET_TOKEN_TTL_MS = 30 * 60 * 1000;


const BCRYPT_HASH_RE = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
const isBcryptHash = (stored) => typeof stored === 'string' && BCRYPT_HASH_RE.test(stored);

const classifyLegacyPasswordHash = (stored) => {
  if (typeof stored !== 'string' || !stored) return 'missing';
  if (/^[a-f0-9]{32}$/i.test(stored)) return 'md5';
  if (/^[a-f0-9]{64}$/i.test(stored)) return 'sha256';
  if (/^[^:]+:[a-f0-9]{64}$/i.test(stored)) return 'hmac-sha256';
  if (stored.startsWith('$2')) return 'invalid-bcrypt';
  return 'plaintext-or-unknown';
};
const getScopedEventId = (user) => user.staff_event_id || user.admin_event_id || null;

const buildSessionUser = async (user) => {
  if (user.role === 'superadmin') {
    return {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      accessScope: 'superadmin',
      eventId: null,
      staffId: null,
      organizationId: null,
      organization: null,
      permissions: { '*': true },
      termsAccepted: !!user.terms_accepted_version,
    };
  }

  if (user.role === 'admin' || user.role === 'owner') {
    return {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      accessScope: 'admin',
      eventId: getScopedEventId(user),
      staffId: null,
      organizationId: user.organization_id || null,
      organization: user.org_name ? { name: user.org_name, branding: user.org_branding } : null,
      orgPlanName: user.org_plan_name || null,
      permissions: { '*': true },
      termsAccepted: !!user.terms_accepted_version,
      onboardingState: {
        startedAt: user.onboarding_started_at,
        completedAt: user.onboarding_completed_at,
        currentStep: user.onboarding_current_step,
        completedSteps: user.onboarding_completed_steps || [],
        dismissed: user.onboarding_dismissed,
        dontShowAgain: user.onboarding_dont_show_again,
        lastSeenVersion: user.onboarding_last_seen_version,
      },
    };
  }

  const eventId = getScopedEventId(user);
  const access = eventId
    ? await resolveEventAccess({ id: user.id, role: user.role, organizationId: user.organization_id }, eventId)
    : { allowed: false, permissions: {} };

  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    accessScope: access.scope || 'staff',
    eventId,
    staffId: access.staffId || null,
    organizationId: user.organization_id || null,
    organization: user.org_name ? { name: user.org_name, branding: user.org_branding } : null,
    staffRole: access.staffRole || null,
    permissions: access.permissions || {},
    termsAccepted: !!user.terms_accepted_version,
  };
};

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
  if (req.headers['x-client-type'] === 'mobile' && req.headers['x-refresh-token']) {
    return req.headers['x-refresh-token'];
  }
  const cookies = parseCookies(req.headers?.cookie || '');
  // Refresh token must come exclusively from the HttpOnly cookie.
  // Accepting it from req.body would defeat the cookie's XSS protection.
  return cookies[REFRESH_COOKIE_NAME] || null;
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

const getRequestContext = (req = {}) => ({
  ipAddress: req.ip || req.headers?.['x-forwarded-for']?.split(',')[0]?.trim() || null,
  userAgent: req.headers?.['user-agent'] || null,
});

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
       LIMIT 1) AS admin_event_id,
      o.branding as org_branding,
      o.name as org_name,
      COALESCE(p.name, active_plan.name) as org_plan_name,
      u.onboarding_started_at, u.onboarding_completed_at, u.onboarding_current_step,
      u.onboarding_completed_steps, u.onboarding_dismissed, u.onboarding_dont_show_again,
      u.onboarding_last_seen_version
     FROM users u
     LEFT JOIN organizations o ON u.organization_id = o.id
     LEFT JOIN subscriptions sub ON sub.organization_id = o.id AND sub.status = 'active'
     LEFT JOIN plans p ON p.id = sub.plan_id
     LEFT JOIN plans active_plan ON active_plan.id = o.active_plan_id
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
       LIMIT 1) AS admin_event_id,
      o.branding as org_branding,
      o.name as org_name,
      COALESCE(p.name, active_plan.name) as org_plan_name,
      u.onboarding_started_at, u.onboarding_completed_at, u.onboarding_current_step,
      u.onboarding_completed_steps, u.onboarding_dismissed, u.onboarding_dont_show_again,
      u.onboarding_last_seen_version
     FROM users u
     LEFT JOIN organizations o ON u.organization_id = o.id
     LEFT JOIN subscriptions sub ON sub.organization_id = o.id AND sub.status = 'active'
     LEFT JOIN plans p ON p.id = sub.plan_id
     LEFT JOIN plans active_plan ON active_plan.id = o.active_plan_id
     WHERE u.id = $1 AND u.status = 'active'
     LIMIT 1`,
    [id]
  );

  return result.rows[0];
};

const fetchActiveUserByEmail = async (email) => {
  const result = await db.query(
    `SELECT *
     FROM users
     WHERE email = $1 AND status = 'active'
     LIMIT 1`,
    [email.toLowerCase()]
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
    return { valid: false, needsRehash: false, needsPasswordReset: true, hashType: 'missing' };
  }

  if (isBcryptHash(stored)) {
    return {
      valid: await bcrypt.compare(password, stored),
      needsRehash: false,
      needsPasswordReset: false,
      hashType: 'bcrypt',
    };
  }

  // Legacy hashes are deliberately never verified or upgraded in-place.
  // Without the original password in plaintext, migration cannot be done
  // safely. The account must use the password-reset flow instead.
  return {
    valid: false,
    needsRehash: false,
    needsPasswordReset: true,
    hashType: classifyLegacyPasswordHash(stored),
  };
};

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

const login = async (req, res, next) => {
  runWithGlobalContext({ actor: { type: 'system_auth' }, reason: 'password-login-lookup' }, async () => {
    try {
      let { email, password } = req.body;
      if (email) email = email.trim();

    if (!email || !password) {
      throw new AppError('Email y contrasena son requeridos', 400, 'MISSING_FIELDS');
    }

    // Buscar usuario
    const user = await fetchSessionUserByEmail(email);
    if (!user) {
      throw new AppError('Email o contrasena incorrecta', 401, 'INVALID_CREDENTIALS');
    }

    const passwordCheck = await verifyPassword(password, user.password_hash);
    if (passwordCheck.needsPasswordReset) {
      throw new AppError(
        'Por seguridad, necesitás restablecer tu contraseña antes de iniciar sesión.',
        403,
        'PASSWORD_RESET_REQUIRED'
      );
    }
    if (!passwordCheck.valid) {
      throw new AppError('Email o contrasena incorrecta', 401, 'INVALID_CREDENTIALS');
    }

    if (!user.email_verified_at) {
      throw new AppError('Debes verificar tu correo para iniciar sesión', 403, 'EMAIL_NOT_VERIFIED');
    }

    // Si tiene MFA habilitado, devolvemos un token de desafío (Challenge) y NO la sesión
    if (user.mfa_enabled) {
      const challengeToken = jwt.sign(
        { userId: user.id, mfaChallenge: true },
        JWT_SECRET,
        { expiresIn: '5m', issuer: 'identifikte-api', audience: 'identifikte-admin' }
      );
      return res.json({
        success: true,
        data: { mfaRequired: true, challengeToken }
      });
    }

    // Update last login
    await db.query(`UPDATE users SET last_login = NOW() WHERE id = $1`, [user.id]);

    req.auditActor = {
      id: user.id,
      role: user.role,
      organizationId: user.organization_id,
    };

    const tokens = await loginSession(user, req);
    const isMobile = req.headers['x-client-type'] === 'mobile';
    setRefreshCookie(res, tokens.refreshToken);

    res.json({
      success: true,
      data: {
        user: await buildSessionUser(user),
        accessToken: tokens.accessToken,
        tokens: {
          accessToken: tokens.accessToken,
          ...(isMobile && { refreshToken: tokens.refreshToken }),
        },
      },
    });
  } catch (err) {
    next(err);
  }
  });
};

const verifyMfaLogin = async (req, res, next) => {
  runWithGlobalContext({ actor: { type: 'system_auth' }, reason: 'password-reset-request' }, async () => {
    try {
      const { challengeToken, code } = req.body;
      if (!challengeToken || !code) {
        throw new AppError('Faltan parámetros requeridos', 400, 'MISSING_FIELDS');
      }

      let payload;
      try {
        payload = jwt.verify(challengeToken, JWT_SECRET, { issuer: 'identifikte-api', audience: 'identifikte-admin' });
      } catch (err) {
        throw new AppError('Token de desafío inválido o expirado', 401, 'INVALID_TOKEN');
      }

      if (!payload.mfaChallenge || !payload.userId) {
        throw new AppError('Token de desafío inválido', 401, 'INVALID_TOKEN');
      }

      const user = await fetchSessionUserById(payload.userId);
      if (!user || !user.mfa_enabled || !user.mfa_secret) {
        throw new AppError('MFA no está habilitado para este usuario', 400, 'MFA_NOT_ENABLED');
      }

      const secret = decryptData(user.mfa_secret);
      
      // Allow a slightly larger time window (window: 1 means current, previous and next 30s)
      const isValid = verifySync({ token: code, secret, epochTolerance: 1 }).valid;
      
      if (!isValid) {
        throw new AppError('Código incorrecto', 401, 'INVALID_MFA_CODE');
      }

      // Update last login
      await db.query(`UPDATE users SET last_login = NOW() WHERE id = $1`, [user.id]);

      req.auditActor = { id: user.id, role: user.role, organizationId: user.organization_id };

      const tokens = await loginSession(user, req);
      const isMobile = req.headers['x-client-type'] === 'mobile';
      setRefreshCookie(res, tokens.refreshToken);

      res.json({
        success: true,
        data: {
          user: await buildSessionUser(user),
          accessToken: tokens.accessToken,
          tokens: { accessToken: tokens.accessToken, ...(isMobile && { refreshToken: tokens.refreshToken }) },
        },
      });
    } catch (err) {
      next(err);
    }
  });
};

const verifyMfaRecovery = async (req, res, next) => {
  runWithGlobalContext({ actor: { type: 'system_auth' }, reason: 'password-reset-token-lookup' }, async () => {
    try {
      const { challengeToken, recoveryCode } = req.body;
      if (!challengeToken || !recoveryCode) {
        throw new AppError('Faltan parámetros requeridos', 400, 'MISSING_FIELDS');
      }

      let payload;
      try {
        payload = jwt.verify(challengeToken, JWT_SECRET, { issuer: 'identifikte-api', audience: 'identifikte-admin' });
      } catch (err) {
        throw new AppError('Token de desafío inválido o expirado', 401, 'INVALID_TOKEN');
      }

      if (!payload.mfaChallenge || !payload.userId) {
        throw new AppError('Token de desafío inválido', 401, 'INVALID_TOKEN');
      }

      const user = await fetchSessionUserById(payload.userId);
      if (!user || !user.mfa_enabled) {
        throw new AppError('MFA no está habilitado para este usuario', 400, 'MFA_NOT_ENABLED');
      }

      // Consume the recovery code atomically. This prevents two concurrent
      // requests from both authenticating with the same one-time code.
      const hashedCode = crypto.createHash('sha256').update(recoveryCode.trim()).digest('hex');
      const result = await db.query(
        `UPDATE user_mfa_recovery_codes
         SET used = TRUE
         WHERE user_id = $1 AND code_hash = $2 AND used = FALSE
         RETURNING id`,
        [user.id, hashedCode]
      );

      if (result.rows.length === 0) {
        throw new AppError('Código de recuperación inválido o ya utilizado', 401, 'INVALID_RECOVERY_CODE');
      }

      // Update last login
      await db.query(`UPDATE users SET last_login = NOW() WHERE id = $1`, [user.id]);

      req.auditActor = { id: user.id, role: user.role, organizationId: user.organization_id };

      const tokens = await loginSession(user, req);
      const isMobile = req.headers['x-client-type'] === 'mobile';
      setRefreshCookie(res, tokens.refreshToken);

      res.json({
        success: true,
        data: {
          user: await buildSessionUser(user),
          accessToken: tokens.accessToken,
          tokens: { accessToken: tokens.accessToken, ...(isMobile && { refreshToken: tokens.refreshToken }) },
        },
      });
    } catch (err) {
      next(err);
    }
  });
};

const requestPasswordReset = async (req, res, next) => {
  try {
    await runWithGlobalContext({ actor: { type: 'system_auth' }, reason: 'password-reset-transaction' }, async () => {
      const client = await db.pool.connect();
      try {
        const email = String(req.body?.email || '').trim().toLowerCase();
        const requestContext = getRequestContext(req);

        if (email) {
          const user = await fetchActiveUserByEmail(email);
          if (user) {
            const token = crypto.randomBytes(32).toString('base64url');
            const tokenHash = sha256(token);
            const expiresAt = new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS);

            await client.query('BEGIN');
            try {
              await client.query(
                `DELETE FROM password_reset_tokens
                 WHERE user_id = $1 AND used_at IS NULL`,
                [user.id]
              );

              await client.query(
                `INSERT INTO password_reset_tokens (
                  user_id,
                  token_hash,
                  expires_at,
                  requested_ip,
                  requested_user_agent,
                  organization_id
                )
                VALUES ($1, $2, $3, $4, $5, $6)`,
                [
                  user.id,
                  tokenHash,
                  expiresAt,
                  requestContext.ipAddress,
                  requestContext.userAgent,
                  user.organization_id || '00000000-0000-0000-0000-000000000001'
                ]
              );

              await queuePasswordResetEmail({ user, token }, { client, correlationId: req.correlationId });
              await client.query('COMMIT');
            } catch (err) {
              await client.query('ROLLBACK');
              throw err;
            }
          }
        }

        res.json({
          success: true,
          message:
            'Si el email existe en nuestro sistema, vas a recibir un enlace para restablecer la contraseña.',
        });
      } finally {
        client.release();
      }
    });
  } catch (err) {
    next(err);
  }
};

const confirmPasswordReset = async (req, res, next) => {
  try {
    await runWithGlobalContext({ actor: { type: 'system_auth' }, reason: 'password-change-transaction' }, async () => {
      const client = await db.pool.connect();
      try {
        const token = String(req.body?.token || '').trim();
        const newPassword = req.body?.newPassword;

        if (!token || !newPassword) {
          throw new AppError('Token y nueva contrasena son requeridos', 400, 'MISSING_FIELDS');
        }

        const tokenHash = sha256(token);
        const requestContext = getRequestContext(req);

        await client.query('BEGIN');
        try {
          const tokenResult = await client.query(
            `SELECT *
             FROM password_reset_tokens
             WHERE token_hash = $1
             FOR UPDATE`,
            [tokenHash]
          );

          const resetToken = tokenResult.rows[0];
          if (
            !resetToken ||
            resetToken.used_at ||
            new Date(resetToken.expires_at).getTime() <= Date.now()
          ) {
            throw new AppError('El enlace de recuperacion es invalido o expiro', 400, 'INVALID_RESET_TOKEN');
          }

          const userResult = await client.query(
            `SELECT *
             FROM users
             WHERE id = $1 AND status = 'active'
             FOR UPDATE`,
            [resetToken.user_id]
          );

          const user = userResult.rows[0];
          if (!user) {
            throw new AppError('El enlace de recuperacion es invalido o expiro', 400, 'INVALID_RESET_TOKEN');
          }

          const passwordHash = await hashPassword(newPassword);

          await client.query(
            `UPDATE users
             SET password_hash = $1,
                 token_version = token_version + 1,
                 updated_at = NOW(),
                 email_verified_at = COALESCE(email_verified_at, NOW()),
                 email_verification_token_hash = NULL
             WHERE id = $2`,
            [passwordHash, user.id]
          );

          await revokeAllSessionsForUser(client, user.id, 'password_reset');

          await client.query(
            `UPDATE password_reset_tokens
             SET used_at = NOW(),
                 used_ip = $2,
                 used_user_agent = $3
             WHERE user_id = $1 AND used_at IS NULL`,
            [user.id, requestContext.ipAddress, requestContext.userAgent]
          );

          await queuePasswordChangedEmail({ user }, { client, correlationId: req.correlationId });

          await client.query('COMMIT');

          res.json({
            success: true,
            message: 'Contraseña actualizada correctamente. Ya podés iniciar sesión.',
          });
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        }
      } finally {
        client.release();
      }
    });
  } catch (err) {
    next(err);
  }
};

const refresh = async (req, res, next) => {
  runWithGlobalContext({ actor: { type: 'system_auth' }, reason: 'refresh-session-lookup' }, async () => {
    try {
      const refreshToken = getRefreshTokenFromRequest(req);
    if (!refreshToken) throw new AppError('Refresh token requerido', 400, 'MISSING_TOKEN');

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET, { algorithms: ['HS256'], issuer: 'identifikte-api', audience: 'identifikte-admin' });
    } catch {
      throw new AppError('Refresh token invalido o expirado', 401, 'INVALID_REFRESH_TOKEN');
    }

    const user = await fetchSessionUserById(decoded.id);
    if (!user) throw new AppError('Usuario no encontrado', 401, 'USER_NOT_FOUND');

    const tokens = await refreshSession({ user, refreshToken, decoded, req });
    const isMobile = req.headers['x-client-type'] === 'mobile';
    setRefreshCookie(res, tokens.refreshToken);

    res.json({
      success: true,
      data: {
        accessToken: tokens.accessToken,
        user: await buildSessionUser(user),
        expiresIn: tokens.expiresIn,
        refreshExpiresIn: tokens.refreshExpiresIn,
        tokens: {
          accessToken: tokens.accessToken,
          ...(isMobile && { refreshToken: tokens.refreshToken }),
        },
      },
    });
  } catch (err) {
    next(err);
  }
  });
};

const extractBearerToken = (header) => {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme === 'Bearer' ? token : null;
};

const logout = async (req, res, next) => {
  const accessToken = extractBearerToken(req.headers.authorization);
  const refreshToken = getRefreshTokenFromRequest(req);
  req.auditActor = {
    id: req.user?.id,
    role: req.user?.role,
    organizationId: req.user?.organizationId,
  };

  // Logout is idempotent and must clear the browser credential even when the
  // durable revocation path has nothing to revoke or returns an error.
  if (!accessToken && !refreshToken) {
    clearRefreshCookie(res);
    return res.json({ success: true, message: 'Sesion cerrada' });
  }

  try {
    const result = await logoutSession({ accessToken, refreshToken, req });
    clearRefreshCookie(res);
    res.json({ success: true, message: result.message });
  } catch (err) {
    // A failed revocation must never leave the old HttpOnly cookie in the
    // browser. The error is still propagated so the caller can distinguish a
    // server-side failure from a successful revocation.
    clearRefreshCookie(res);
    next(err);
  }
};

const revokeOtherSessions = async (req, res, next) => {
  let client;
  try {
    client = await db.pool.connect();
    if (!req.user?.id || !req.user?.familyId) {
      throw new AppError('No se pudo identificar la sesión actual', 400, 'SESSION_NOT_IDENTIFIED');
    }

    await client.query('BEGIN');
    const revokedCount = await revokeOtherSessionsForUser(client, req.user.id, req.user.familyId);
    await client.query('COMMIT');

    req.auditActor = { id: req.user.id, role: req.user.role, organizationId: req.user.organizationId };
    req.auditEntityId = req.user.id;
    req.auditDetails = { revoked_sessions: revokedCount };
    res.json({
      success: true,
      message: revokedCount === 1 ? 'Se cerró otra sesión.' : `Se cerraron ${revokedCount} sesiones.`,
      data: { revokedCount },
    });
  } catch (err) {
    await client?.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client?.release();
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

const acceptTerms = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new AppError('No autenticado', 401);
    }
    const { termsVersion, privacyVersion } = req.body;
    if (!termsVersion || !privacyVersion) {
      throw new AppError('Versiones requeridas', 400);
    }
    const ip = req.headers['x-forwarded-for'] || req.connection.remoteAddress;
    
    await db.query(
      `UPDATE users 
       SET terms_accepted_version = $1, terms_accepted_at = NOW(), 
           privacy_accepted_version = $2, privacy_accepted_at = NOW(),
           terms_accepted_ip = $3
       WHERE id = $4`,
      [termsVersion, privacyVersion, ip, userId]
    );

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
};

const updateOnboardingState = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new AppError('No autenticado', 401);
    }
    const {
      currentStep,
      completedSteps,
      dismissed,
      dontShowAgain,
      lastSeenVersion,
      markAsStarted,
      markAsCompleted
    } = req.body;

    const existingRes = await db.query(
      `SELECT onboarding_started_at, onboarding_completed_at, onboarding_current_step,
              onboarding_completed_steps, onboarding_dismissed, onboarding_dont_show_again,
              onboarding_last_seen_version
       FROM users WHERE id = $1`,
      [userId]
    );
    const oldState = existingRes.rows[0];

    const updates = [];
    const values = [];
    let paramIndex = 1;

    if (currentStep !== undefined) {
      updates.push(`onboarding_current_step = $${paramIndex++}`);
      values.push(currentStep);
    }
    if (completedSteps !== undefined) {
      updates.push(`onboarding_completed_steps = $${paramIndex++}::jsonb`);
      values.push(JSON.stringify(completedSteps));
    }
    if (dismissed !== undefined) {
      updates.push(`onboarding_dismissed = $${paramIndex++}`);
      values.push(dismissed);
    }
    if (dontShowAgain !== undefined) {
      updates.push(`onboarding_dont_show_again = $${paramIndex++}`);
      values.push(dontShowAgain);
    }
    if (lastSeenVersion !== undefined) {
      updates.push(`onboarding_last_seen_version = $${paramIndex++}`);
      values.push(lastSeenVersion);
    }
    if (markAsStarted) {
      updates.push(`onboarding_started_at = COALESCE(onboarding_started_at, NOW())`);
    }
    if (markAsCompleted) {
      updates.push(`onboarding_completed_at = NOW()`);
    }

    if (updates.length > 0) {
      await db.query(
        `UPDATE users SET ${updates.join(', ')} WHERE id = $${paramIndex}`,
        [...values, userId]
      );
    }

    const result = await db.query(
      `SELECT onboarding_started_at, onboarding_completed_at, onboarding_current_step,
              onboarding_completed_steps, onboarding_dismissed, onboarding_dont_show_again,
              onboarding_last_seen_version
       FROM users WHERE id = $1`,
      [userId]
    );

    const user = result.rows[0];

    const { calculateDiff } = require('../utils/auditUtils');
    const diffConfig = [
      { field: 'onboarding_current_step', label: 'Paso Actual' },
      { field: 'onboarding_completed_steps', label: 'Pasos Completados' },
      { field: 'onboarding_dismissed', label: 'Descartado', transform: (v) => v ? 'Sí' : 'No' },
      { field: 'onboarding_dont_show_again', label: 'No volver a mostrar', transform: (v) => v ? 'Sí' : 'No' }
    ];

    req.auditDetails = {
      changed_fields: calculateDiff(oldState, user, diffConfig),
    };

    res.json({
      success: true,
      data: {
        startedAt: user.onboarding_started_at,
        completedAt: user.onboarding_completed_at,
        currentStep: user.onboarding_current_step,
        completedSteps: user.onboarding_completed_steps || [],
        dismissed: user.onboarding_dismissed,
        dontShowAgain: user.onboarding_dont_show_again,
        lastSeenVersion: user.onboarding_last_seen_version,
      }
    });
  } catch (err) {
    next(err);
  }
};

// --- EMAIL VERIFICATION ---
const verifyEmail = async (req, res, next) => {
  try {
    const token = String(req.body?.token || '').trim();
    if (!token) throw new AppError('Token inválido', 400, 'INVALID_TOKEN');
    const tokenHash = sha256(token);

    await db.withGlobalTransaction(
      { actor: { type: 'system_auth' }, reason: 'verify-email-token' },
      async (client) => {
        const userResult = await client.query(
          `SELECT id, full_name, email, pending_email, organization_id, role
           FROM users
           WHERE email_verification_token_hash = $1
             AND email_verification_expires_at > NOW()
             AND status = 'active'
           FOR UPDATE`,
          [tokenHash]
        );
        const user = userResult.rows[0];
        if (!user) throw new AppError('El enlace es inválido o ha expirado', 400, 'INVALID_TOKEN');

        let verifiedEmail = null;
        if (user.pending_email) {
          const conflict = await client.query(
            'SELECT id FROM users WHERE email = $1 AND id != $2 FOR UPDATE',
            [user.pending_email, user.id]
          );
          if (conflict.rows.length > 0) {
            throw new AppError('El nuevo correo ya está en uso', 409, 'EMAIL_IN_USE');
          }

          verifiedEmail = user.pending_email;
          await client.query(
            `UPDATE users
             SET email = $1,
                 pending_email = NULL,
                 email_verified_at = NOW(),
                 email_verification_token_hash = NULL,
                 email_verification_expires_at = NULL,
                 email_change_cancel_token_hash = NULL,
                 email_change_cancel_expires_at = NULL,
                 email_change_requested_at = NULL,
                 token_version = token_version + 1
             WHERE id = $2 AND email_verification_token_hash = $3`,
            [verifiedEmail, user.id, tokenHash]
          );
          await revokeAllSessionsForUser(client, user.id, 'email_change');
          await queueEmailChangeNotification({
            to: user.email,
            kind: 'completed',
            fullName: user.full_name,
            newEmail: verifiedEmail,
            organizationId: user.organization_id,
          }, { client, correlationId: req.correlationId });
          await queueEmailChangeNotification({
            to: verifiedEmail,
            kind: 'completed',
            fullName: user.full_name,
            newEmail: verifiedEmail,
            organizationId: user.organization_id,
          }, { client, correlationId: req.correlationId });
        } else {
          await client.query(
            `UPDATE users
             SET email_verified_at = NOW(),
                 email_verification_token_hash = NULL,
                 email_verification_expires_at = NULL
             WHERE id = $1 AND email_verification_token_hash = $2`,
            [user.id, tokenHash]
          );
        }

        req.auditActor = { id: user.id, role: user.role, organizationId: user.organization_id };
        req.auditEntityId = user.id;
        req.auditDetails = { email_change_completed: Boolean(verifiedEmail) };
        return verifiedEmail;
      }
    );

    res.json({ success: true, message: 'Correo verificado exitosamente' });
  } catch (err) {
    next(err);
  }
};

const sendVerificationEmail = async (user, token, options = {}) => {
  const baseUrl = String(require('../config/env').ADMIN_FRONTEND_URL || '').replace(/\/$/, '');
  const verifyUrl = `${baseUrl}/verify-email?token=${token}`;

  await queueEmailVerificationEmail({
    to: user.pending_email || user.email,
    fullName: user.full_name,
    verifyUrl,
    organizationId: user.organization_id,
  }, options);
};

const resendVerification = async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) throw new AppError('Email requerido', 400);

    await db.withGlobalTransaction(
      { actor: { type: 'system_auth' }, reason: 'resend-email-verification' },
      async (client) => {
        const userRes = await client.query(
          `SELECT id, email, pending_email, full_name, organization_id, email_verified_at
           FROM users
           WHERE (email = $1 OR pending_email = $1) AND status = 'active'
           FOR UPDATE`,
          [email]
        );
        // Ambiguous matches can occur when one account's current address is
        // another account's pending address. Fail closed without identifying either account.
        if (userRes.rows.length !== 1) return;
        const user = userRes.rows[0];
        if (!user) return;

        const isPendingEmailTarget = user.pending_email === email;
        if (user.email_verified_at && !isPendingEmailTarget) return;

        const token = crypto.randomBytes(32).toString('base64url');
        const tokenHash = sha256(token);
        const update = await client.query(
          `UPDATE users
           SET email_verification_token_hash = $1,
               email_verification_expires_at = NOW() + INTERVAL '24 hours'
           WHERE id = $2 AND status = 'active'
             AND (email = $3 OR pending_email = $3)
           RETURNING id`,
          [tokenHash, user.id, email]
        );
        if (update.rowCount > 0) {
          await sendVerificationEmail(user, token, { client, correlationId: req.correlationId });
        }
      }
    );

    res.json({ success: true, message: 'Si el correo existe y requiere verificación, se ha enviado un enlace.' });
  } catch (err) {
    next(err);
  }
};

const updateProfileEmail = async (req, res, next) => {
  try {
    const userId = req.user.id;
    let { email, password, mfaCode } = req.body;
    if (!email) throw new AppError('Email requerido', 400);
    email = email.trim().toLowerCase();
    if (!password) throw new AppError('Ingresá tu contraseña para cambiar el correo', 400, 'PASSWORD_REQUIRED');

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      const userResult = await client.query(
        `SELECT id, full_name, email, password_hash, mfa_enabled, mfa_secret, organization_id
         FROM users WHERE id = $1 AND status = 'active' FOR UPDATE`,
        [userId]
      );
      const user = userResult.rows[0];
      if (!user) throw new AppError('Usuario no encontrado', 404);
      if (email === user.email.toLowerCase()) throw new AppError('El nuevo correo debe ser diferente al actual', 400, 'EMAIL_UNCHANGED');

      const passwordCheck = await verifyPassword(password, user.password_hash);
      if (passwordCheck.needsPasswordReset) {
        throw new AppError('Por seguridad, restablecé tu contraseña antes de cambiar el correo', 403, 'PASSWORD_RESET_REQUIRED');
      }
      if (!passwordCheck.valid) throw new AppError('Contraseña incorrecta', 401, 'INVALID_CREDENTIALS');

      if (user.mfa_enabled) {
        if (!mfaCode) throw new AppError('Ingresá el código de tu aplicación autenticadora', 400, 'MFA_CODE_REQUIRED');
        const secret = decryptData(user.mfa_secret);
        if (!verifySync({ token: mfaCode, secret, epochTolerance: 1 }).valid) {
          throw new AppError('Código de autenticación incorrecto', 401, 'INVALID_MFA_CODE');
        }
      }

      const conflict = await client.query(
        `SELECT id FROM users WHERE (email = $1 OR pending_email = $1) AND id != $2`,
        [email, userId]
      );
      if (conflict.rows.length > 0) throw new AppError('El correo ya está en uso', 409, 'EMAIL_IN_USE');

      const verificationToken = crypto.randomBytes(32).toString('base64url');
      const cancellationToken = crypto.randomBytes(32).toString('base64url');
      await client.query(
        `UPDATE users
         SET pending_email = $1,
             email_verification_token_hash = $2,
             email_verification_expires_at = NOW() + INTERVAL '24 hours',
             email_change_cancel_token_hash = $3,
             email_change_cancel_expires_at = NOW() + INTERVAL '24 hours',
             email_change_requested_at = NOW()
         WHERE id = $4`,
        [email, sha256(verificationToken), sha256(cancellationToken), userId]
      );

      const baseUrl = String(require('../config/env').ADMIN_FRONTEND_URL || '').replace(/\/$/, '');
      await queueEmailVerificationEmail({
        to: email,
        fullName: user.full_name,
        verifyUrl: `${baseUrl}/verify-email?token=${encodeURIComponent(verificationToken)}`,
        organizationId: user.organization_id,
      }, { client, correlationId: req.correlationId });
      await queueEmailChangeNotification({
        to: user.email,
        kind: 'requested',
        fullName: user.full_name,
        newEmail: email,
        cancelUrl: `${baseUrl}/cancel-email-change?token=${encodeURIComponent(cancellationToken)}`,
        organizationId: user.organization_id,
      }, { client, correlationId: req.correlationId });
      await client.query('COMMIT');
      req.auditActor = { id: user.id, role: user.role, organizationId: user.organization_id };
      req.auditEntityId = userId;
      req.auditDetails = { new_email_domain: email.split('@')[1] || null };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    res.json({ success: true, message: 'Enviamos una confirmación a tu nuevo correo y una alerta a tu dirección actual.' });
  } catch (err) {
    next(err);
  }
};

const cancelProfileEmailChange = async (req, res, next) => {
  try {
    const token = String(req.body?.token || '').trim();
    if (!token) throw new AppError('El enlace de cancelación es inválido o expiró', 400, 'INVALID_EMAIL_CHANGE_TOKEN');

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `UPDATE users
         SET pending_email = NULL,
             email_verification_token_hash = NULL,
             email_verification_expires_at = NULL,
             email_change_cancel_token_hash = NULL,
             email_change_cancel_expires_at = NULL,
             email_change_requested_at = NULL
         WHERE email_change_cancel_token_hash = $1
           AND email_change_cancel_expires_at > NOW()
           AND pending_email IS NOT NULL
         RETURNING id, role, organization_id`,
        [sha256(token)]
      );
      if (!result.rows[0]) throw new AppError('El enlace de cancelación es inválido, expiró o ya fue utilizado', 400, 'INVALID_EMAIL_CHANGE_TOKEN');
      await client.query('COMMIT');
      req.auditActor = { id: result.rows[0].id, role: result.rows[0].role, organizationId: result.rows[0].organization_id };
      req.auditEntityId = result.rows[0].id;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    res.json({ success: true, message: 'El cambio de correo fue cancelado. Tu dirección actual sigue protegida.' });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  login,
  verifyMfaLogin,
  verifyMfaRecovery,
  refresh,
  logout,
  revokeOtherSessions,
  verifyEmail,
  resendVerification,
  updateProfileEmail,
  cancelProfileEmailChange,
  requestPasswordReset,
  confirmPasswordReset,
  createUser,
  BCRYPT_ROUNDS,
  hashPassword,
  acceptTerms,
  updateOnboardingState,
  verifyPassword,
};
