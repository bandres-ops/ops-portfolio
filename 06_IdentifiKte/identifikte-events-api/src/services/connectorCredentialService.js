const crypto = require('crypto');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { getConnectorDefinition, validateCredentials, CONNECTOR_AUTH_TYPES } = require('./connectorRegistry');
const { encryptCredentialPayload, decryptCredentialPayload, KEY_VERSION } = require('./connectorCredentialCrypto');
const { hasFeature } = require('./billing/featureEntitlementService');

const COLUMNS = `id, organization_id, connector_installation_id, auth_type, credential_version,
  encryption_key_version, created_at, updated_at, expires_at, last_refreshed_at, revoked_at,
  created_by, updated_by, provider_account_name, provider_account_email, granted_scopes, connection_state`;

const requireAuthType = (installation, authType) => {
  const definition = getConnectorDefinition(installation.connector_key);
  if (!definition) throw new AppError('El conector ya no está disponible.', 409, 'CONNECTOR_NOT_AVAILABLE');
  const type = authType || definition.auth.type;
  if (type !== definition.auth.type || !Object.values(CONNECTOR_AUTH_TYPES).includes(type)) throw new AppError('El método de autenticación no coincide con el conector.', 400, 'CONNECTOR_AUTH_TYPE_INVALID');
  return type;
};

const safeMetadata = (row) => row ? ({ id: row.id, authType: row.auth_type, credentialVersion: row.credential_version, encryptionKeyVersion: row.encryption_key_version, connectionState: row.connection_state, createdAt: row.created_at, updatedAt: row.updated_at, expiresAt: row.expires_at, lastRefreshedAt: row.last_refreshed_at, revokedAt: row.revoked_at, providerAccountName: row.provider_account_name || null, providerAccountEmail: row.provider_account_email || null, grantedScopes: row.granted_scopes || [] }) : null;

const loadInstallation = async ({ organizationId, installationId, client = db, forUpdate = false }) => {
  const result = await client.query(`SELECT id, organization_id, connector_key, status FROM organization_connector_installations WHERE organization_id = $1 AND id = $2${forUpdate ? ' FOR UPDATE' : ''}`, [organizationId, installationId]);
  if (!result.rows[0]) throw new AppError('Instalación de conector no encontrada.', 404, 'CONNECTOR_INSTALLATION_NOT_FOUND');
  return result.rows[0];
};

const getMetadata = async ({ organizationId, installationId, client = db }) => {
  const result = await client.query(`SELECT ${COLUMNS} FROM connector_credentials WHERE organization_id = $1 AND connector_installation_id = $2 AND revoked_at IS NULL`, [organizationId, installationId]);
  return safeMetadata(result.rows[0]);
};

const save = async ({ organizationId, installationId, createdBy, authType, payload, metadata = {}, client = db }) => {
  const installation = await loadInstallation({ organizationId, installationId, client, forUpdate: true });
  if (installation.status === 'DISABLED') throw new AppError('La instalación está deshabilitada.', 409, 'CONNECTOR_INSTALLATION_DISABLED');
  const resolvedAuthType = requireAuthType(installation, authType);
  validateCredentials(installation.connector_key, payload);
  const envelope = encryptCredentialPayload({ payload, organizationId, connectorInstallationId: installationId, authType: resolvedAuthType });
  const result = await client.query(`INSERT INTO connector_credentials (id, organization_id, connector_installation_id, auth_type, credential_version, encryption_key_version, encrypted_payload, expires_at, created_by, updated_by, provider_account_name, provider_account_email, granted_scopes, connection_state) VALUES ($1, $2, $3, $4, 'v1', $5, $6::jsonb, $7, $8, $8, $9, $10, $11, 'CONNECTED') ON CONFLICT (connector_installation_id) DO UPDATE SET auth_type = EXCLUDED.auth_type, credential_version = EXCLUDED.credential_version, encryption_key_version = EXCLUDED.encryption_key_version, encrypted_payload = EXCLUDED.encrypted_payload, expires_at = EXCLUDED.expires_at, updated_at = NOW(), updated_by = EXCLUDED.updated_by, provider_account_name = EXCLUDED.provider_account_name, provider_account_email = EXCLUDED.provider_account_email, granted_scopes = EXCLUDED.granted_scopes, connection_state = 'CONNECTED', revoked_at = NULL RETURNING ${COLUMNS}`, [crypto.randomUUID(), organizationId, installationId, resolvedAuthType, envelope.keyVersion, JSON.stringify(envelope), metadata.expiresAt || null, createdBy, metadata.providerAccountName || null, metadata.providerAccountEmail || null, Array.isArray(metadata.grantedScopes) ? metadata.grantedScopes : []]);
  return safeMetadata(result.rows[0]);
};

const getForExecution = async ({ organizationId, installationId, client = db }) => {
  const installation = await loadInstallation({ organizationId, installationId, client });
  if (installation.status === 'DISABLED') throw new AppError('La instalación está deshabilitada.', 409, 'CONNECTOR_INSTALLATION_DISABLED');
  const org = await client.query('SELECT status FROM organizations WHERE id = $1', [organizationId]);
  if (org.rows[0]?.status && org.rows[0].status !== 'active') throw new AppError('La organización no puede ejecutar conectores en este momento.', 403, 'ORGANIZATION_SUSPENDED');
  if (!(await hasFeature(organizationId, null, 'CUSTOM_INTEGRATIONS', client))) throw new AppError('La organización no tiene habilitadas las integraciones personalizadas.', 403, 'FEATURE_NOT_ENTITLED');
  const result = await client.query(`SELECT auth_type, encrypted_payload, revoked_at, expires_at, connection_state FROM connector_credentials WHERE organization_id = $1 AND connector_installation_id = $2 AND revoked_at IS NULL`, [organizationId, installationId]);
  const row = result.rows[0];
  if (!row) throw new AppError('Esta integración necesita ser conectada.', 409, 'CONNECTOR_CREDENTIALS_MISSING');
  if (row.connection_state === 'REAUTH_REQUIRED') throw new AppError('Esta integración necesita ser reconectada.', 409, 'CONNECTOR_REAUTH_REQUIRED');
  const payload = decryptCredentialPayload({ envelope: row.encrypted_payload, organizationId, connectorInstallationId: installationId, authType: row.auth_type });
  return { authType: row.auth_type, expiresAt: row.expires_at, payload };
};

const disconnect = async ({ organizationId, installationId, updatedBy, client = db }) => {
  await loadInstallation({ organizationId, installationId, client, forUpdate: true });
  const result = await client.query(`UPDATE connector_credentials SET revoked_at = COALESCE(revoked_at, NOW()), connection_state = 'DISCONNECTED', updated_at = NOW(), updated_by = $3 WHERE organization_id = $1 AND connector_installation_id = $2 RETURNING ${COLUMNS}`, [organizationId, installationId, updatedBy]);
  return safeMetadata(result.rows[0]);
};

const markReauthRequired = async ({ organizationId, installationId, updatedBy, client = db }) => {
  const result = await client.query(`UPDATE connector_credentials SET connection_state = 'REAUTH_REQUIRED', updated_at = NOW(), updated_by = $3 WHERE organization_id = $1 AND connector_installation_id = $2 AND revoked_at IS NULL RETURNING ${COLUMNS}`, [organizationId, installationId, updatedBy]);
  return safeMetadata(result.rows[0]);
};

// The caller supplies the provider-specific refresh request. The row lock keeps
// concurrent workers from refreshing the same installation simultaneously.
const refresh = async ({ organizationId, installationId, updatedBy, refreshFn, client = db }) => {
  if (typeof refreshFn !== 'function') throw new AppError('La operación de refresh es inválida.', 500, 'CONNECTOR_REFRESH_HANDLER_INVALID');
  const installation = await loadInstallation({ organizationId, installationId, client, forUpdate: true });
  const result = await client.query(`SELECT ${COLUMNS}, encrypted_payload FROM connector_credentials WHERE organization_id = $1 AND connector_installation_id = $2 AND revoked_at IS NULL FOR UPDATE`, [organizationId, installationId]);
  const row = result.rows[0];
  if (!row) throw new AppError('Esta integración necesita ser conectada.', 409, 'CONNECTOR_CREDENTIALS_MISSING');
  const current = decryptCredentialPayload({ envelope: row.encrypted_payload, organizationId, connectorInstallationId: installationId, authType: row.auth_type });
  let replacement;
  try { replacement = await refreshFn(current); } catch (error) { if (error?.code === 'invalid_grant') await markReauthRequired({ organizationId, installationId, updatedBy, client }); throw error; }
  if (!replacement?.accessToken) throw new AppError('El proveedor no devolvió una credencial válida.', 502, 'CONNECTOR_REFRESH_RESPONSE_INVALID');
  const payload = { ...current, ...replacement, refreshToken: replacement.refreshToken || current.refreshToken || null };
  validateCredentials(installation.connector_key, payload);
  const envelope = encryptCredentialPayload({ payload, organizationId, connectorInstallationId: installationId, authType: row.auth_type });
  const updated = await client.query(`UPDATE connector_credentials SET encrypted_payload = $3::jsonb, encryption_key_version = $4, expires_at = $5, last_refreshed_at = NOW(), updated_at = NOW(), updated_by = $6, connection_state = 'CONNECTED' WHERE organization_id = $1 AND connector_installation_id = $2 RETURNING ${COLUMNS}`, [organizationId, installationId, JSON.stringify(envelope), envelope.keyVersion, replacement.expiresAt || null, updatedBy]);
  return safeMetadata(updated.rows[0]);
};

const withConnectorCredentials = async ({ organizationId, installationId, fn, client = db }) => {
  if (typeof fn !== 'function') throw new AppError('La operación del conector es inválida.', 500, 'CONNECTOR_EXECUTION_HANDLER_INVALID');
  const credentials = await getForExecution({ organizationId, installationId, client });
  return fn(credentials.payload, { authType: credentials.authType, expiresAt: credentials.expiresAt });
};

module.exports = { COLUMNS, safeMetadata, getMetadata, save, getForExecution, disconnect, markReauthRequired, refresh, withConnectorCredentials, KEY_VERSION };
