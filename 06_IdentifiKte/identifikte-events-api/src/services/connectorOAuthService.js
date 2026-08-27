const crypto = require('crypto');
const { AppError } = require('../middleware/errorHandler');
const { getConnectorDefinition } = require('./connectorRegistry');
const stateStore = require('./connectorOAuthStateStore');

const createPkce = () => { const verifier = crypto.randomBytes(32).toString('base64url'); const challenge = crypto.createHash('sha256').update(verifier).digest('base64url'); return { verifier, challenge }; };
const beginAuthorization = async ({ organizationId, installationId, userId, connectorKey, redirectUri }) => { const definition = getConnectorDefinition(connectorKey); if (!definition || definition.auth.type !== 'OAUTH2') throw new AppError('El conector no tiene un flujo OAuth disponible.', 404, 'CONNECTOR_OAUTH_NOT_AVAILABLE'); if (!/^https:\/\//i.test(redirectUri || '')) throw new AppError('La URL de retorno OAuth no es válida.', 400, 'CONNECTOR_OAUTH_REDIRECT_INVALID'); const pkce = createPkce(); const state = await stateStore.create({ organizationId, installationId, userId, connectorKey, codeVerifier: pkce.verifier }); const url = new URL(definition.auth.authorizationEndpoint); url.searchParams.set('response_type', 'code'); url.searchParams.set('client_id', definition.auth.clientId); url.searchParams.set('redirect_uri', redirectUri); url.searchParams.set('state', state); url.searchParams.set('code_challenge', pkce.challenge); url.searchParams.set('code_challenge_method', 'S256'); if (definition.auth.scopes?.length) url.searchParams.set('scope', definition.auth.scopes.join(' ')); return { url: url.toString(), state }; };
const consumeAuthorizationState = (input) => stateStore.consume(input);
const exchangeAuthorizationCode = async ({ connectorKey, code, redirectUri, codeVerifier }) => {
  const definition = getConnectorDefinition(connectorKey);
  if (!definition || definition.auth.type !== 'OAUTH2') throw new AppError('El conector no tiene un flujo OAuth disponible.', 404, 'CONNECTOR_OAUTH_NOT_AVAILABLE');
  if (typeof code !== 'string' || !code.trim() || typeof codeVerifier !== 'string' || !codeVerifier) throw new AppError('La respuesta OAuth no es válida.', 400, 'CONNECTOR_OAUTH_CALLBACK_INVALID');
  const clientSecret = definition.auth.clientSecretEnv ? process.env[definition.auth.clientSecretEnv] : null;
  if (!definition.auth.clientId || !clientSecret) throw new AppError('La configuración OAuth del conector no está disponible.', 503, 'CONNECTOR_OAUTH_CONFIGURATION_MISSING');
  let response;
  try {
    response = await fetch(definition.auth.tokenEndpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: new URLSearchParams({ grant_type: 'authorization_code', code: code.trim(), client_id: definition.auth.clientId, client_secret: clientSecret, redirect_uri: redirectUri, code_verifier: codeVerifier }) });
  } catch (_error) { throw new AppError('No se pudo completar la conexión con el proveedor.', 502, 'CONNECTOR_OAUTH_PROVIDER_UNAVAILABLE'); }
  let body = null;
  try { body = await response.json(); } catch (_error) { body = null; }
  if (!response.ok) { const errorCode = body?.error === 'invalid_grant' ? 'CONNECTOR_REAUTH_REQUIRED' : 'CONNECTOR_OAUTH_EXCHANGE_FAILED'; throw new AppError(errorCode === 'CONNECTOR_REAUTH_REQUIRED' ? 'La autorización expiró. Es necesario volver a conectar la integración.' : 'El proveedor rechazó la conexión.', 502, errorCode); }
  if (!body?.access_token) throw new AppError('El proveedor no devolvió una credencial válida.', 502, 'CONNECTOR_OAUTH_RESPONSE_INVALID');
  return { accessToken: body.access_token, refreshToken: body.refresh_token || null, tokenType: body.token_type || null, grantedScopes: typeof body.scope === 'string' ? body.scope.split(/\s+/).filter(Boolean) : [], providerAccountId: body.user_id || body.account_id || null, expiresIn: Number.isFinite(Number(body.expires_in)) ? Number(body.expires_in) : null };
};
module.exports = { createPkce, beginAuthorization, consumeAuthorizationState, exchangeAuthorizationCode };
