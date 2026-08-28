const CALLBACK_PATH = '/settings/billing/mp-callback';

const normalizeBaseUrl = (value) => String(value || '').trim().replace(/\/$/, '');

const getMercadoPagoOAuthRedirectUri = ({ adminFrontendUrl, frontendUrl } = {}) => {
  const baseUrl = normalizeBaseUrl(adminFrontendUrl || frontendUrl);
  return baseUrl ? `${baseUrl}${CALLBACK_PATH}` : null;
};

const getMissingMercadoPagoOAuthConfig = ({ clientId, clientSecret, redirectUri, adminFrontendUrl, requireAdminFrontendUrl = false } = {}) => [
  !clientId || clientId === 'TEST' ? 'MERCADOPAGO_CLIENT_ID' : null,
  !clientSecret || clientSecret === 'TEST' ? 'MERCADOPAGO_CLIENT_SECRET' : null,
  !redirectUri || (requireAdminFrontendUrl && !adminFrontendUrl) ? 'ADMIN_FRONTEND_URL' : null,
].filter(Boolean);

module.exports = {
  CALLBACK_PATH,
  getMercadoPagoOAuthRedirectUri,
  getMissingMercadoPagoOAuthConfig,
};
