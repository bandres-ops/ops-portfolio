const crypto = require('crypto');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { getConnectorDefinition, listConnectorDefinitions, validateConfiguration, CONNECTOR_STATUSES } = require('./connectorRegistry');

const MAX_NAME_LENGTH = 100;
const MAX_CONFIGURATION_BYTES = 16 * 1024;
const MAX_INSTALLATIONS_DEFAULT = 20;
const INSTALLATION_COLUMNS = `id, organization_id, connector_key, connector_version, name, status,
  configuration, created_at, updated_at, created_by, disabled_at, last_health_check_at,
  last_success_at, last_error_at, last_error_code, safe_summary`;

const positiveEnv = (name, fallback) => {
  const value = Number.parseInt(process.env[name], 10);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

const normalizeName = (value) => {
  if (typeof value !== 'string' || !value.trim()) throw new AppError('El nombre de la instalación es requerido.', 400, 'CONNECTOR_NAME_REQUIRED');
  const name = value.trim();
  if (name.length > MAX_NAME_LENGTH) throw new AppError(`El nombre no puede superar ${MAX_NAME_LENGTH} caracteres.`, 400, 'CONNECTOR_NAME_TOO_LONG');
  return name;
};

const normalizeConfiguration = (configuration) => {
  const value = configuration === undefined || configuration === null ? {} : configuration;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AppError('La configuración del conector debe ser un objeto.', 400, 'CONNECTOR_CONFIGURATION_INVALID');
  if (Buffer.byteLength(JSON.stringify(value), 'utf8') > MAX_CONFIGURATION_BYTES) throw new AppError('La configuración del conector supera el tamaño permitido.', 400, 'CONNECTOR_CONFIGURATION_TOO_LARGE');
  return value;
};

const configurationSummary = (configuration) => ({ keys: Object.keys(configuration || {}).sort() });

const safeDto = (row) => {
  const definition = getConnectorDefinition(row.connector_key);
  return {
    id: row.id,
    connectorKey: row.connector_key,
    connectorVersion: row.connector_version,
    displayName: definition?.displayName || 'Conector no disponible',
    name: row.name,
    status: row.status,
    capabilities: definition ? [...definition.capabilities] : [],
    configuration: configurationSummary(row.configuration),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdBy: row.created_by,
    disabledAt: row.disabled_at,
    health: {
      lastHealthCheckAt: row.last_health_check_at,
      lastSuccessAt: row.last_success_at,
      lastErrorAt: row.last_error_at,
      lastErrorCode: row.last_error_code,
      summary: row.safe_summary || null,
    },
  };
};

const list = async ({ organizationId, client = db }) => {
  const result = await client.query(`SELECT ${INSTALLATION_COLUMNS} FROM organization_connector_installations WHERE organization_id = $1 ORDER BY created_at DESC`, [organizationId]);
  return result.rows.map(safeDto);
};

const get = async ({ organizationId, id, client = db }) => {
  const result = await client.query(`SELECT ${INSTALLATION_COLUMNS} FROM organization_connector_installations WHERE organization_id = $1 AND id = $2`, [organizationId, id]);
  if (!result.rows[0]) throw new AppError('Instalación de conector no encontrada.', 404, 'CONNECTOR_INSTALLATION_NOT_FOUND');
  return safeDto(result.rows[0]);
};

const create = async ({ organizationId, createdBy, input = {}, client = db }) => {
  const definition = getConnectorDefinition(input.connectorKey);
  if (!definition) throw new AppError('El conector solicitado no está disponible.', 404, 'CONNECTOR_NOT_AVAILABLE');
  const name = normalizeName(input.name || definition.displayName);
  const configuration = normalizeConfiguration(input.configuration);
  validateConfiguration(definition.key, configuration);
  const count = await client.query(`SELECT COUNT(*)::int AS count FROM organization_connector_installations WHERE organization_id = $1 AND status <> $2`, [organizationId, CONNECTOR_STATUSES.DISABLED]);
  if (count.rows[0].count >= positiveEnv('MAX_CONNECTOR_INSTALLATIONS_PER_ORG', MAX_INSTALLATIONS_DEFAULT)) throw new AppError('Alcanzaste el límite de instalaciones de conectores para tu organización.', 402, 'CONNECTOR_INSTALLATION_LIMIT_REACHED');
  const result = await client.query(`INSERT INTO organization_connector_installations (id, organization_id, connector_key, connector_version, name, status, configuration, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8) RETURNING ${INSTALLATION_COLUMNS}`, [crypto.randomUUID(), organizationId, definition.key, definition.version, name, CONNECTOR_STATUSES.PENDING_CONFIGURATION, JSON.stringify(configuration), createdBy]);
  return safeDto(result.rows[0]);
};

const updateConfiguration = async ({ organizationId, id, input = {}, client = db }) => {
  const allowed = ['name', 'configuration'];
  const unknown = Object.keys(input).filter((key) => !allowed.includes(key));
  if (unknown.length) throw new AppError('La actualización contiene campos no permitidos.', 400, 'CONNECTOR_UPDATE_FIELDS_INVALID');
  const current = await client.query(`SELECT ${INSTALLATION_COLUMNS} FROM organization_connector_installations WHERE organization_id = $1 AND id = $2 FOR UPDATE`, [organizationId, id]);
  if (!current.rows[0]) throw new AppError('Instalación de conector no encontrada.', 404, 'CONNECTOR_INSTALLATION_NOT_FOUND');
  const row = current.rows[0];
  if (row.status === CONNECTOR_STATUSES.DISABLED) throw new AppError('La instalación está deshabilitada.', 409, 'CONNECTOR_INSTALLATION_DISABLED');
  const configuration = input.configuration === undefined ? row.configuration : normalizeConfiguration(input.configuration);
  if (input.configuration !== undefined) validateConfiguration(row.connector_key, configuration);
  const name = input.name === undefined ? row.name : normalizeName(input.name);
  const result = await client.query(`UPDATE organization_connector_installations SET name = $3, configuration = $4::jsonb, status = $5, updated_at = NOW() WHERE organization_id = $1 AND id = $2 RETURNING ${INSTALLATION_COLUMNS}`, [organizationId, id, name, JSON.stringify(configuration), CONNECTOR_STATUSES.PENDING_CONFIGURATION]);
  return safeDto(result.rows[0]);
};

const setDisabled = async ({ organizationId, id, disabled, client = db }) => {
  const status = disabled ? CONNECTOR_STATUSES.DISABLED : CONNECTOR_STATUSES.PENDING_CONFIGURATION;
  const result = await client.query(`UPDATE organization_connector_installations SET status = $3, disabled_at = ${disabled ? 'NOW()' : 'NULL'}, updated_at = NOW() WHERE organization_id = $1 AND id = $2 RETURNING ${INSTALLATION_COLUMNS}`, [organizationId, id, status]);
  if (!result.rows[0]) throw new AppError('Instalación de conector no encontrada.', 404, 'CONNECTOR_INSTALLATION_NOT_FOUND');
  return safeDto(result.rows[0]);
};

module.exports = { list, get, create, updateConfiguration, setDisabled, listConnectorDefinitions, safeDto };
