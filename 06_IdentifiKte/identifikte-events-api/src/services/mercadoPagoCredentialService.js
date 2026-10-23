const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { MERCADOPAGO_CLIENT_ID, MERCADOPAGO_CLIENT_SECRET } = require('../config/env');
const { encrypt, decryptIfEncrypted } = require('./cryptoService');

const MP_API_BASE_URL = process.env.MERCADOPAGO_API_BASE_URL || 'https://api.mercadopago.com';

const REFRESH_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10000;

const readCredentials = async (organizationId) => {
  const result = await db.query(
    `SELECT organization_id, mp_access_token, mp_refresh_token, mp_public_key, mp_user_id, mp_expires_at
       FROM billing_details WHERE organization_id = $1 LIMIT 1`,
    [organizationId]
  );
  const row = result.rows[0];
  if (!row?.mp_access_token) return null;
  return {
    ...row,
    accessToken: decryptIfEncrypted(row.mp_access_token),
    refreshToken: decryptIfEncrypted(row.mp_refresh_token),
    expiresAt: row.mp_expires_at ? new Date(row.mp_expires_at) : null,
  };
};

const tokenIsFreshEnough = (credentials, now = Date.now()) => (
  credentials?.accessToken
  && (!credentials.expiresAt || credentials.expiresAt.getTime() - now > REFRESH_WINDOW_MS)
);

const requestRefresh = async (refreshToken) => {
  const response = await fetch(`${MP_API_BASE_URL}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      client_id: MERCADOPAGO_CLIENT_ID,
      client_secret: MERCADOPAGO_CLIENT_SECRET,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error('Mercado Pago no aceptó la renovación de credenciales.');
    error.code = 'MP_TOKEN_REFRESH_REJECTED';
    error.statusCode = response.status;
    throw error;
  }
  if (!data?.access_token || !data?.refresh_token) {
    const error = new Error('Mercado Pago devolvió una respuesta de renovación incompleta.');
    error.code = 'MP_TOKEN_REFRESH_RESPONSE_INVALID';
    throw error;
  }
  return data;
};

const persistRotatedCredentials = async (organizationId, current, tokenData) => {
  if (tokenData.user_id != null && current.mp_user_id != null
      && String(tokenData.user_id) !== String(current.mp_user_id)) {
    throw new AppError('La cuenta de Mercado Pago cambió durante la renovación. Volvé a conectar la cuenta.', 409, 'MP_TOKEN_SELLER_MISMATCH');
  }
  const expiresAt = new Date(Date.now() + Number(tokenData.expires_in || 15552000) * 1000);
  const updated = await db.query(
    `UPDATE billing_details
        SET mp_access_token = $1, mp_refresh_token = $2, mp_expires_at = $3, updated_at = NOW()
      WHERE organization_id = $4 AND mp_access_token = $5 AND mp_refresh_token IS NOT DISTINCT FROM $6`,
    [encrypt(tokenData.access_token), encrypt(tokenData.refresh_token), expiresAt, organizationId, current.mp_access_token, current.mp_refresh_token]
  );
  if (updated.rowCount === 1) {
    return { ...current, accessToken: tokenData.access_token, refreshToken: tokenData.refresh_token, expiresAt };
  }

  // Another request rotated the credentials first. Use only the persisted pair.
  const latest = await readCredentials(organizationId);
  if (tokenIsFreshEnough(latest)) return latest;
  throw new AppError('No pudimos confirmar la renovación de Mercado Pago. Reconectá la cuenta e intentá nuevamente.', 409, 'MP_TOKEN_REFRESH_RACE');
};

const getOrganizationCredentials = async (organizationId, { forceRefresh = false } = {}) => {
  let credentials = await readCredentials(organizationId);
  if (!credentials) throw new AppError('La organización no tiene una cuenta de Mercado Pago conectada.', 409, 'MERCADOPAGO_DISCONNECTED');
  if (!forceRefresh && tokenIsFreshEnough(credentials)) return credentials;

  if (!credentials.refreshToken || !MERCADOPAGO_CLIENT_ID || !MERCADOPAGO_CLIENT_SECRET) {
    throw new AppError('La conexión de Mercado Pago venció. Reconectá la cuenta para continuar.', 409, 'MP_RECONNECT_REQUIRED');
  }
  try {
    const tokenData = await requestRefresh(credentials.refreshToken);
    return await persistRotatedCredentials(organizationId, credentials, tokenData);
  } catch (error) {
    if (error?.code === 'MP_TOKEN_SELLER_MISMATCH') throw error;
    // A concurrent refresh may have rotated the refresh token while this call
    // was in flight. Compare against persisted credentials before asking for reconnection.
    const latest = await readCredentials(organizationId);
    const changed = latest
      && (latest.mp_access_token !== credentials.mp_access_token || latest.mp_refresh_token !== credentials.mp_refresh_token);
    if (changed && tokenIsFreshEnough(latest)) return latest;
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new AppError('Mercado Pago está tardando en renovar la conexión. Intentá nuevamente en unos minutos.', 503, 'MP_TOKEN_REFRESH_TEMPORARY');
    }
    throw new AppError('No pudimos renovar la conexión con Mercado Pago. Reconectá la cuenta e intentá nuevamente.', 409, 'MP_RECONNECT_REQUIRED');
  }
};

const getOrganizationAccessToken = async (organizationId, options) => {
  const credentials = await getOrganizationCredentials(organizationId, options);
  return credentials.accessToken;
};

module.exports = { REFRESH_WINDOW_MS, readCredentials, tokenIsFreshEnough, getOrganizationCredentials, getOrganizationAccessToken };
