const { AppError } = require('../middleware/errorHandler');

const normalizeToken = (value) => {
  const token = String(value || '').trim();
  if (!token || token.length > 4096) throw new AppError('El token de dispositivo no es válido.', 400, 'INVALID_PUSH_TOKEN');
  return token;
};

const register = async ({ client, organizationId, userId, token, platform, appVersion }) => {
  const normalizedToken = normalizeToken(token);
  if (String(platform || '').toUpperCase() !== 'ANDROID') {
    throw new AppError('La plataforma de push no es compatible.', 400, 'UNSUPPORTED_PUSH_PLATFORM');
  }
  const result = await client.query(`
    INSERT INTO push_devices (organization_id, user_id, provider, platform, token, app_version, enabled, revoked_at, last_seen_at, updated_at)
    VALUES ($1, $2, 'FCM', 'ANDROID', $3, $4, TRUE, NULL, NOW(), NOW())
    ON CONFLICT (provider, token) DO UPDATE SET
      organization_id = EXCLUDED.organization_id,
      user_id = EXCLUDED.user_id,
      platform = EXCLUDED.platform,
      app_version = EXCLUDED.app_version,
      enabled = TRUE,
      revoked_at = NULL,
      last_seen_at = NOW(),
      updated_at = NOW()
    RETURNING id, provider, platform, enabled, last_seen_at`,
    [organizationId, userId, normalizedToken, String(appVersion || '').trim().slice(0, 80) || null]);
  return result.rows[0];
};

const revoke = async ({ client, organizationId, userId, token }) => {
  const normalizedToken = normalizeToken(token);
  const result = await client.query(`
    UPDATE push_devices
       SET enabled = FALSE, revoked_at = COALESCE(revoked_at, NOW()), updated_at = NOW()
     WHERE organization_id = $1 AND user_id = $2 AND provider = 'FCM' AND token = $3
    RETURNING id`, [organizationId, userId, normalizedToken]);
  return { revoked: Boolean(result.rows[0]) };
};

const activeDevicesForUser = async ({ client, organizationId, userId }) => {
  const result = await client.query(`
    SELECT id, token
      FROM push_devices
     WHERE organization_id = $1 AND user_id = $2 AND provider = 'FCM' AND platform = 'ANDROID'
       AND enabled = TRUE AND revoked_at IS NULL`, [organizationId, userId]);
  return result.rows;
};

const revokeTokens = async ({ client, organizationId, tokens }) => {
  if (!tokens.length) return 0;
  const result = await client.query(`
    UPDATE push_devices
       SET enabled = FALSE, revoked_at = COALESCE(revoked_at, NOW()), updated_at = NOW()
     WHERE organization_id = $1 AND provider = 'FCM' AND token = ANY($2::text[])`, [organizationId, tokens]);
  return result.rowCount;
};

module.exports = { register, revoke, activeDevicesForUser, revokeTokens };

