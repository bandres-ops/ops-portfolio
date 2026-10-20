const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { tenantStore } = require('../middleware/tenantContext');
const {
  MERCADOPAGO_CLIENT_ID,
  MERCADOPAGO_CLIENT_SECRET,
  FRONTEND_URL,
  ADMIN_FRONTEND_URL,
} = require('../config/appConfig');
const { createOAuthState, consumeOAuthState } = require('../services/mercadoPagoOAuthStateStore');
const { encrypt, decryptIfEncrypted } = require('../services/cryptoService');
const {
  getMercadoPagoOAuthRedirectUri,
  getMissingMercadoPagoOAuthConfig,
} = require('../services/mercadoPagoOAuthConfig');

const MP_API_BASE_URL = 'https://api.mercadopago.com';

const getMpAuthUrl = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();
    const clientId = MERCADOPAGO_CLIENT_ID;
    const redirectUri = getMercadoPagoOAuthRedirectUri({ adminFrontendUrl: ADMIN_FRONTEND_URL, frontendUrl: FRONTEND_URL });
    const requireAdminFrontendUrl = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    const missingConfig = getMissingMercadoPagoOAuthConfig({
      clientId,
      clientSecret: MERCADOPAGO_CLIENT_SECRET,
      redirectUri,
      adminFrontendUrl: ADMIN_FRONTEND_URL,
      requireAdminFrontendUrl,
    });

    if (missingConfig.length > 0 && process.env.NODE_ENV !== 'development' && process.env.NODE_ENV !== 'test') {
      throw new AppError(
        'La conexión con Mercado Pago no está configurada en el servidor. Contactá al administrador.',
        503,
        'MERCADOPAGO_OAUTH_NOT_CONFIGURED'
      );
    }

    const state = await createOAuthState({
      organizationId,
      userId: req.user?.id,
      sessionId: req.user?.sid,
    });

    if (!clientId || clientId === 'TEST') {
      // Mock flow if no real client ID is set and not in production
      return res.json({
        success: true,
        data: {
          url: `${redirectUri}?code=MOCK_CODE_${organizationId}&state=${state}`
        }
      });
    }

    const authUrl = new URL('https://auth.mercadopago.com/authorization');
    authUrl.searchParams.append('client_id', clientId);
    authUrl.searchParams.append('response_type', 'code');
    authUrl.searchParams.append('platform_id', 'mp');
    authUrl.searchParams.append('state', state);
    authUrl.searchParams.append('redirect_uri', redirectUri);
    authUrl.searchParams.append('scope', 'offline_access');

    res.json({ success: true, data: { url: authUrl.toString() } });
  } catch (err) {
    next(err);
  }
};

const mpCallback = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();
    const { code, state } = req.body;

    const stateContext = await consumeOAuthState({
      state,
      organizationId,
      userId: req.user?.id,
      sessionId: req.user?.sid,
    });
    if (!stateContext) {
      throw new AppError('La autorización de Mercado Pago no es válida o expiró.', 400, 'MP_OAUTH_STATE_INVALID');
    }

    if (!code) {
      throw new AppError('Código de autorización es requerido', 400);
    }

    const clientId = MERCADOPAGO_CLIENT_ID;
    const clientSecret = MERCADOPAGO_CLIENT_SECRET;
    const redirectUri = getMercadoPagoOAuthRedirectUri({ adminFrontendUrl: ADMIN_FRONTEND_URL, frontendUrl: FRONTEND_URL });
    const missingConfig = getMissingMercadoPagoOAuthConfig({
      clientId,
      clientSecret,
      redirectUri,
      adminFrontendUrl: ADMIN_FRONTEND_URL,
      requireAdminFrontendUrl: process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging',
    });

    if (missingConfig.length > 0 && process.env.NODE_ENV !== 'development' && process.env.NODE_ENV !== 'test') {
      throw new AppError(
        'La conexión con Mercado Pago no está configurada en el servidor. Contactá al administrador.',
        503,
        'MERCADOPAGO_OAUTH_NOT_CONFIGURED'
      );
    }

    let tokenData;

    if (!clientId || clientId === 'TEST' || code.startsWith('MOCK_CODE_')) {
      if (process.env.NODE_ENV === 'production') {
        throw new AppError('La integración con Mercado Pago aún no ha sido configurada en el servidor.', 400);
      }
      // Mock token generation
      tokenData = {
        access_token: `mock_access_token_${organizationId}`,
        refresh_token: `mock_refresh_token_${organizationId}`,
        public_key: `mock_public_key_${organizationId}`,
        user_id: `mock_user_id_${organizationId}`,
        expires_in: 15552000 // 180 days
      };
    } else {
      // Real token exchange
      const response = await fetch(`${MP_API_BASE_URL}/oauth/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        body: new URLSearchParams({
          client_secret: clientSecret,
          client_id: clientId,
          grant_type: 'authorization_code',
          code: code,
          redirect_uri: redirectUri
        })
      });

      tokenData = await response.json();

      if (!response.ok) {
        throw new AppError(
          tokenData.message || 'Mercado Pago rechazó la autorización.',
          502,
          'MP_OAUTH_ERROR'
        );
      }
    }

    if (!tokenData?.access_token || !tokenData?.refresh_token || !tokenData?.user_id) {
      throw new AppError('Mercado Pago no devolvió las credenciales necesarias para completar la conexión.', 502, 'MP_OAUTH_RESPONSE_INVALID');
    }

    // Save tokens in billing_details
    const expiresAt = new Date();
    expiresAt.setSeconds(expiresAt.getSeconds() + (tokenData.expires_in || 15552000));

    await db.query(`
      UPDATE billing_details 
      SET mp_access_token = $1,
          mp_refresh_token = $2,
          mp_public_key = $3,
          mp_user_id = $4,
          mp_expires_at = $5,
          updated_at = NOW()
      WHERE organization_id = $6
    `, [
      encrypt(tokenData.access_token),
      encrypt(tokenData.refresh_token),
      tokenData.public_key,
      String(tokenData.user_id),
      expiresAt,
      organizationId
    ]);

    res.json({ success: true, message: 'Mercado Pago conectado exitosamente' });
  } catch (err) {
    next(err);
  }
};

const disconnectMp = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();

    await db.query(`
      UPDATE billing_details 
      SET mp_access_token = NULL,
          mp_refresh_token = NULL,
          mp_public_key = NULL,
          mp_user_id = NULL,
          mp_expires_at = NULL,
          updated_at = NOW()
      WHERE organization_id = $1
    `, [organizationId]);

    res.json({ success: true, message: 'Mercado Pago desconectado exitosamente' });
  } catch (err) {
    next(err);
  }
};

const getMpStatus = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();

    const result = await db.query(`
      SELECT mp_access_token, mp_refresh_token, mp_expires_at 
      FROM billing_details 
      WHERE organization_id = $1
    `, [organizationId]);

    const row = result.rows[0];
    const isConnected = !!row?.mp_access_token;
    let reconnectRequired = false;

    // Migrate credentials created by the previous plaintext implementation
    // when the organization next opens this status screen. The conditional
    // update avoids replacing a credential rotated concurrently.
    if (isConnected && String(row.mp_access_token).split(':').length !== 3) {
      const encryptedAccessToken = encrypt(row.mp_access_token);
      const encryptedRefreshToken = row.mp_refresh_token ? encrypt(decryptIfEncrypted(row.mp_refresh_token)) : null;
      await db.query(`
        UPDATE billing_details
        SET mp_access_token = $1, mp_refresh_token = $2, updated_at = NOW()
        WHERE organization_id = $3 AND mp_access_token = $4
      `, [encryptedAccessToken, encryptedRefreshToken, organizationId, row.mp_access_token]);
      row.mp_access_token = encryptedAccessToken;
      row.mp_refresh_token = encryptedRefreshToken;
    }
    
    if (isConnected && row.mp_expires_at) {
      const now = new Date();
      const expiresAt = new Date(row.mp_expires_at);
      // If it expires in less than 30 days, we try to refresh it.
      const daysUntilExpiration = (expiresAt - now) / (1000 * 60 * 60 * 24);
      
      if (daysUntilExpiration < 30 && row.mp_refresh_token && MERCADOPAGO_CLIENT_ID && MERCADOPAGO_CLIENT_ID !== 'TEST') {
         try {
           const refreshResponse = await fetch(`${MP_API_BASE_URL}/oauth/token`, {
             method: 'POST',
             headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' },
             body: new URLSearchParams({
               client_secret: MERCADOPAGO_CLIENT_SECRET,
               client_id: MERCADOPAGO_CLIENT_ID,
               grant_type: 'refresh_token',
               refresh_token: decryptIfEncrypted(row.mp_refresh_token)
             })
           });
           
           if (refreshResponse.ok) {
             const tokenData = await refreshResponse.json();
             if (!tokenData?.access_token || !tokenData?.refresh_token) {
               reconnectRequired = true;
             } else {
             const newExpiresAt = new Date();
             newExpiresAt.setSeconds(newExpiresAt.getSeconds() + (tokenData.expires_in || 15552000));
             
             await db.query(`
               UPDATE billing_details 
               SET mp_access_token = $1, mp_refresh_token = $2, mp_expires_at = $3, updated_at = NOW()
               WHERE organization_id = $4
             `, [encrypt(tokenData.access_token), encrypt(tokenData.refresh_token), newExpiresAt, organizationId]);
             
             reconnectRequired = false;
             }
           } else {
             reconnectRequired = true;
           }
         } catch (_e) {
           reconnectRequired = true;
         }
      } else if (expiresAt < now) {
         reconnectRequired = true;
      }
    }

    res.json({ success: true, data: { isConnected, reconnectRequired } });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getMpAuthUrl,
  mpCallback,
  disconnectMp,
  getMpStatus
};
