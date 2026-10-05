const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { tenantStore } = require('../middleware/tenantContext');
const { AppError } = require('../middleware/errorHandler');
const { JWT_SECRET, JWT_REFRESH_SECRET } = require('../config/env');
const {
  lockRefreshFamily,
  lockLegacyRefreshToken,
  lockRefreshFamiliesForUser,
} = require('./refreshSessionLockService');

const ACCESS_TOKEN_TTL_SECONDS = 60 * 60;
const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days for attendees

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

const getRequestContext = (req = {}) => ({
  ipAddress: req.ip || req.headers?.['x-forwarded-for']?.split(',')[0]?.trim() || null,
  userAgent: req.headers?.['user-agent'] || null,
});

const withClient = async (fn) => {
  return tenantStore.run({ scope: 'public' }, async () => {
    const client = await db.pool.connect();
    try { return await fn(client); } finally { client.release(); }
  });
};

const buildSessionClaims = (attendee, session) => ({
  id: attendee.id,
  email: attendee.email,
  role: 'attendee',
  tokenVersion: Number(attendee.token_version || 0),
  sid: session.sessionId,
  familyId: session.familyId,
});

const signTokenPair = (attendee, session) => {
  const claims = buildSessionClaims(attendee, session);

  const accessToken = jwt.sign(claims, JWT_SECRET, {
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    algorithm: 'HS256',
    issuer: 'identifikte-api',
    audience: 'identifikte-attendee',
  });

  const refreshToken = jwt.sign(
    {
      id: attendee.id,
      familyId: session.familyId,
    },
    JWT_REFRESH_SECRET,
    {
      expiresIn: REFRESH_TOKEN_TTL_SECONDS,
      jwtid: session.sessionId,
      algorithm: 'HS256',
      issuer: 'identifikte-api',
      audience: 'identifikte-attendee',
    }
  );

  return {
    accessToken,
    refreshToken,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    refreshExpiresIn: REFRESH_TOKEN_TTL_SECONDS,
    sessionId: session.sessionId,
    familyId: session.familyId,
  };
};

const insertRefreshSession = async (
  client,
  { attendeeId, sessionId, familyId, refreshToken, expiresAt, ipAddress, userAgent }
) => {
  const result = await client.query(
    `
      INSERT INTO attendee_refresh_sessions (
        attendee_id,
        family_id,
        jti,
        token_hash,
        expires_at,
        created_ip,
        created_user_agent,
        last_ip,
        last_user_agent
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $6, $7)
      RETURNING *
    `,
    [
      attendeeId,
      familyId,
      sessionId,
      sha256(refreshToken),
      expiresAt,
      ipAddress,
      userAgent,
    ]
  );

  return result.rows[0];
};

const fetchSessionByRefreshToken = async (client, decoded, refreshToken, { forUpdate = true } = {}) => {
  const lockClause = forUpdate ? ' FOR UPDATE' : '';
  if (decoded?.jti) {
    const byJti = await client.query(
      `SELECT * FROM attendee_refresh_sessions WHERE jti = $1 LIMIT 1${lockClause}`,
      [decoded.jti]
    );
    if (byJti.rows.length > 0) return byJti.rows[0];
    return null;
  }

  const tokenHash = sha256(refreshToken);
  const byHash = await client.query(
    `SELECT * FROM attendee_refresh_sessions WHERE token_hash = $1 LIMIT 1${lockClause}`,
    [tokenHash]
  );
  return byHash.rows[0] || null;
};

const lockAndFetchSessionByRefreshToken = async (client, decoded, refreshToken) => {
  const tokenHash = sha256(refreshToken);
  let session;

  if (decoded?.familyId) {
    await lockRefreshFamily(client, 'attendee', decoded.familyId);
    session = await fetchSessionByRefreshToken(client, decoded, refreshToken);
    if (session && session.family_id !== decoded.familyId) {
      throw new AppError('Refresh token invalido o expirado', 401, 'INVALID_REFRESH_TOKEN');
    }
    return session;
  }

  if (!decoded?.jti) {
    await lockLegacyRefreshToken(client, 'attendee', tokenHash);
  }

  session = await fetchSessionByRefreshToken(client, decoded, refreshToken, { forUpdate: false });
  if (!session) return null;

  await lockRefreshFamily(client, 'attendee', session.family_id);
  return fetchSessionByRefreshToken(client, decoded, refreshToken);
};

const rotateRefreshSession = async (client, currentSession, attendee, requestContext) => {
  const nextSessionId = crypto.randomUUID();
  const nextFamilyId = currentSession.family_id || crypto.randomUUID();
  const nextSession = {
    sessionId: nextSessionId,
    familyId: nextFamilyId,
  };

  const tokens = signTokenPair(attendee, nextSession);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);

  const claimed = await client.query(
    `
      UPDATE attendee_refresh_sessions
      SET revoked_at = NOW(),
          revoked_reason = 'rotated',
          replaced_by_jti = $1,
          last_used_at = NOW(),
          last_ip = $2,
          last_user_agent = $3
      WHERE id = $4
        AND revoked_at IS NULL
        AND replaced_by_jti IS NULL
      RETURNING id
    `,
    [nextSessionId, requestContext.ipAddress, requestContext.userAgent, currentSession.id]
  );

  if (claimed.rowCount !== 1) return null;

  await insertRefreshSession(client, {
    attendeeId: attendee.id,
    sessionId: nextSessionId,
    familyId: nextFamilyId,
    refreshToken: tokens.refreshToken,
    expiresAt,
    ipAddress: requestContext.ipAddress,
    userAgent: requestContext.userAgent,
  });

  return tokens;
};

const revokeSessionFamily = async (client, familyId, reason = 'logout', attendeeId = null) => {
  await lockRefreshFamily(client, 'attendee', familyId);
  let query = `
      UPDATE attendee_refresh_sessions
      SET revoked_at = NOW(),
          revoked_reason = COALESCE(revoked_reason, $2)
      WHERE family_id = $1 AND revoked_at IS NULL
  `;
  const params = [familyId, reason];

  if (attendeeId) {
    query += ` AND attendee_id = $3`;
    params.push(attendeeId);
  }

  const result = await client.query(query, params);
  return result.rowCount;
};

const revokeAllSessionsForAttendee = async (client, attendeeId, reason = 'logout') => {
  await lockRefreshFamiliesForUser(client, 'attendee', attendeeId);
  await client.query(
    `
      UPDATE attendee_refresh_sessions
      SET revoked_at = NOW(),
          revoked_reason = COALESCE(revoked_reason, $2)
      WHERE attendee_id = $1 AND revoked_at IS NULL
    `,
    [attendeeId, reason]
  );
};

const fetchAccessTokenSession = async (client, sessionId) => {
  const result = await client.query(
    `SELECT * FROM attendee_refresh_sessions WHERE jti = $1 LIMIT 1`,
    [sessionId]
  );
  return result.rows[0] || null;
};

const loginSession = async (attendee, req, transactionClient = null) => {
  const createSession = async (client) => {
    const requestContext = getRequestContext(req);
    const session = {
      sessionId: crypto.randomUUID(),
      familyId: crypto.randomUUID(),
    };
    const tokens = signTokenPair(attendee, session);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);

    await insertRefreshSession(client, {
      attendeeId: attendee.id,
      sessionId: session.sessionId,
      familyId: session.familyId,
      refreshToken: tokens.refreshToken,
      expiresAt,
      ipAddress: requestContext.ipAddress,
      userAgent: requestContext.userAgent,
    });

    return tokens;
  };

  return transactionClient
    ? createSession(transactionClient)
    : db.withPublicTransaction(createSession);
};

const refreshSession = async ({ attendee, refreshToken, decoded, req }) =>
  withClient(async (client) => {
    const requestContext = getRequestContext(req);
    let committed = false;

    await client.query('BEGIN');
    try {
      let session = await lockAndFetchSessionByRefreshToken(client, decoded, refreshToken);

      if (!session) {
        throw new AppError('Refresh token invalido o expirado', 401, 'INVALID_REFRESH_TOKEN');
      }

      const now = Date.now();
      if (session && session.expires_at && new Date(session.expires_at).getTime() <= now) {
        throw new AppError('Refresh token invalido o expirado', 401, 'INVALID_REFRESH_TOKEN');
      }

      if (session && (session.revoked_at || session.replaced_by_jti)) {
        await revokeSessionFamily(client, session.family_id, 'reuse_detected');
        await client.query('COMMIT');
        committed = true;
        throw new AppError('Refresh token reutilizado o revocado', 401, 'REFRESH_TOKEN_REUSED');
      }

      const tokens = await rotateRefreshSession(client, session, attendee, requestContext);
      if (!tokens) {
        await revokeSessionFamily(client, session.family_id, 'reuse_detected', attendee.id);
        await client.query('COMMIT');
        committed = true;
        throw new AppError('Refresh token reutilizado o revocado', 401, 'REFRESH_TOKEN_REUSED');
      }
      await client.query('COMMIT');
      committed = true;
      return tokens;
    } catch (err) {
      if (!committed) {
        await client.query('ROLLBACK');
      }
      throw err;
    }
  });

const logoutSession = async ({ accessToken, refreshToken, req }) =>
  tenantStore.run(
    { scope: 'public', actor: { type: 'attendee' }, reason: 'revoke-attendee-refresh-session' },
    () => withClient(async (client) => {
    const requestContext = getRequestContext(req);
    let committed = false;

    await client.query('BEGIN');
    try {
      let targetUserId = null;
      let familyId = null;

      if (refreshToken) {
        let decodedRefresh;
        try {
          decodedRefresh = jwt.verify(refreshToken, JWT_REFRESH_SECRET, { algorithms: ['HS256'], issuer: 'identifikte-api', audience: 'identifikte-attendee' });
        } catch {
          decodedRefresh = null;
        }

        if (decodedRefresh) {
          targetUserId = decodedRefresh.id || null;
          const session = await lockAndFetchSessionByRefreshToken(client, decodedRefresh, refreshToken);

          if (session) {
            targetUserId = session.attendee_id;
            familyId = session.family_id;
          }
        }
      }

      if (accessToken) {
        try {
          const decodedAccess = jwt.verify(accessToken, JWT_SECRET, { algorithms: ['HS256'], issuer: 'identifikte-api', audience: 'identifikte-attendee' });
          if (targetUserId && decodedAccess.id && targetUserId !== decodedAccess.id) {
            throw new AppError('Token inválido o expirado', 401, 'INVALID_TOKEN');
          }

          targetUserId = targetUserId || decodedAccess.id || null;

          if (decodedAccess.sid) {
            let session = await fetchAccessTokenSession(client, decodedAccess.sid);
            if (session) {
              await lockRefreshFamily(client, 'attendee', session.family_id);
              session = await client.query(
                `SELECT * FROM attendee_refresh_sessions WHERE jti = $1 LIMIT 1 FOR UPDATE`,
                [decodedAccess.sid]
              ).then((result) => result.rows[0] || null);
              if (!session) throw new AppError('Token inválido o expirado', 401, 'INVALID_TOKEN');
              if (targetUserId && session.attendee_id && targetUserId !== session.attendee_id) {
                throw new AppError('Token inválido o expirado', 401, 'INVALID_TOKEN');
              }

              familyId = familyId || session.family_id;
              targetUserId = session.attendee_id;
            }
          }
        } catch {
          if (!targetUserId && !familyId) {
            throw new AppError('Token inválido o expirado', 401, 'INVALID_TOKEN');
          }
        }
      }

      if (!targetUserId) {
        throw new AppError('Token requerido', 400, 'MISSING_TOKEN');
      }

      if (familyId) {
        await revokeSessionFamily(client, familyId, 'logout');
      } else {
        await revokeAllSessionsForAttendee(client, targetUserId, 'logout');
      }

      if (!familyId) {
        await client.query(
          `
            UPDATE attendees
            SET token_version = token_version + 1,
                updated_at = NOW()
            WHERE id = $1
          `,
          [targetUserId]
        );
      }

      await client.query(
        `
          UPDATE attendee_refresh_sessions
          SET last_used_at = NOW(),
              last_ip = COALESCE($2, last_ip),
              last_user_agent = COALESCE($3, last_user_agent)
          WHERE attendee_id = $1
            AND ($4::uuid IS NULL OR family_id = $4)
        `,
        [targetUserId, requestContext.ipAddress, requestContext.userAgent, familyId]
      );

      await client.query('COMMIT');
      committed = true;
      return { success: true, message: 'Sesion cerrada' };
    } catch (err) {
      if (!committed) {
        await client.query('ROLLBACK');
      }
      throw err;
    }
    })
  );

module.exports = {
  loginSession,
  refreshSession,
  logoutSession,
  revokeAllSessionsForAttendee,
  revokeSessionFamily,
  fetchSessionByRefreshToken,
  lockAndFetchSessionByRefreshToken,
  fetchAccessTokenSession,
  signTokenPair,
  sha256,
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_SECONDS,
};
