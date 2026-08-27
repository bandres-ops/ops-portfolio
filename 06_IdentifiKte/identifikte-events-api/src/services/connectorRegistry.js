const { AppError } = require('../middleware/errorHandler');

// Connector definitions are deliberately code-owned. Database rows may only
// reference a key/version; they can never provide executable connector code.
const CONNECTOR_STATUSES = Object.freeze({
  PENDING_CONFIGURATION: 'PENDING_CONFIGURATION',
  CONNECTED: 'CONNECTED',
  DEGRADED: 'DEGRADED',
  ERROR: 'ERROR',
  DISCONNECTED: 'DISCONNECTED',
  DISABLED: 'DISABLED',
});

const CONNECTOR_CAPABILITIES = Object.freeze([
  'events.read',
  'registrations.read',
  'attendance.read',
  'incidents.read',
  'messages.send',
]);

const CONNECTOR_AUTH_TYPES = Object.freeze({ OAUTH2: 'OAUTH2', API_TOKEN: 'API_TOKEN', API_KEY: 'API_KEY' });

// Intentionally empty in V1. A provider is only exposed after a reviewed,
// code-defined adapter and validation contract is shipped.
const definitions = new Map();

const normalizeKey = (value) => String(value || '').trim().toLowerCase();

const validateDefinition = (definition) => {
  if (!definition || !/^[a-z][a-z0-9._-]{1,63}$/.test(definition.key)) throw new Error('Invalid connector definition key');
  if (!definition.displayName || !definition.version || !definition.authType) throw new Error('Incomplete connector definition');
  if (!Array.isArray(definition.capabilities) || definition.capabilities.some((capability) => !CONNECTOR_CAPABILITIES.includes(capability))) throw new Error('Invalid connector capabilities');
  if (typeof definition.validateConfiguration !== 'function') throw new Error('Connector configuration validator is required');
  if (typeof definition.validateCredentials !== 'function') throw new Error('Connector credential validator is required');
  if (!definition.auth || !CONNECTOR_AUTH_TYPES[definition.auth.type]) throw new Error('Connector auth strategy is required');
  if (definition.auth.type === CONNECTOR_AUTH_TYPES.OAUTH2 && (!definition.auth.authorizationEndpoint || !definition.auth.tokenEndpoint || ![definition.auth.authorizationEndpoint, definition.auth.tokenEndpoint].every((url) => /^https:\/\//i.test(url)))) throw new Error('OAuth endpoints must be controlled HTTPS URLs');
  if (definition.adapter && typeof definition.adapter !== 'object') throw new Error('Connector adapter must be an object');
  if (definition.operations && (!Array.isArray(definition.operations) || definition.operations.some((operation) => !operation.key || typeof operation.validateInput !== 'function'))) throw new Error('Invalid connector operations');
};

const registerConnectorDefinition = (definition) => {
  validateDefinition(definition);
  definitions.set(definition.key, Object.freeze({ ...definition, capabilities: Object.freeze([...definition.capabilities]) }));
};

const getConnectorDefinition = (key) => definitions.get(normalizeKey(key)) || null;
const listConnectorDefinitions = () => [...definitions.values()].map((definition) => ({
  key: definition.key,
  displayName: definition.displayName,
  version: definition.version,
  authType: definition.authType,
  auth: { type: definition.auth.type },
  capabilities: [...definition.capabilities],
  configurationSchema: definition.configurationSchema || null,
}));

const requireConnectorDefinition = (key) => {
  const definition = getConnectorDefinition(key);
  if (!definition) throw new AppError('El conector solicitado no está disponible.', 404, 'CONNECTOR_NOT_AVAILABLE');
  return definition;
};

const validateConfiguration = (key, configuration = {}) => {
  const definition = requireConnectorDefinition(key);
  if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) throw new AppError('La configuración del conector debe ser un objeto.', 400, 'CONNECTOR_CONFIGURATION_INVALID');
  const result = definition.validateConfiguration(configuration);
  if (result !== true && result !== undefined) throw new AppError(typeof result === 'string' ? result : 'La configuración del conector no es válida.', 400, 'CONNECTOR_CONFIGURATION_INVALID');
  return true;
};

const validateCredentials = (key, credentials = {}) => {
  const definition = requireConnectorDefinition(key);
  if (!credentials || typeof credentials !== 'object' || Array.isArray(credentials)) throw new AppError('La credencial del conector debe ser un objeto.', 400, 'CONNECTOR_CREDENTIAL_INVALID');
  const result = definition.validateCredentials(credentials);
  if (result !== true && result !== undefined) throw new AppError(typeof result === 'string' ? result : 'La credencial del conector no es válida.', 400, 'CONNECTOR_CREDENTIAL_INVALID');
  return true;
};

const getOperationDefinition = (connectorKey, operationKey) => {
  const definition = requireConnectorDefinition(connectorKey);
  return definition.operations?.find((operation) => operation.key === operationKey) || null;
};

const validateOperationInput = (connectorKey, operationKey, input = {}) => {
  const operation = getOperationDefinition(connectorKey, operationKey);
  if (!operation) throw new AppError('La operación no está soportada por este conector.', 400, 'CONNECTOR_OPERATION_UNSUPPORTED');
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError('La entrada de la operación no es válida.', 400, 'CONNECTOR_OPERATION_INPUT_INVALID');
  if (Buffer.byteLength(JSON.stringify(input), 'utf8') > 32 * 1024) throw new AppError('La entrada de la operación supera el tamaño permitido.', 400, 'CONNECTOR_OPERATION_INPUT_TOO_LARGE');
  const sensitive = JSON.stringify(input).match(/"(?:access[_-]?token|refresh[_-]?token|client[_-]?secret|authorization|api[_-]?key|password)"\s*:/i);
  if (sensitive) throw new AppError('La entrada de la operación no puede contener credenciales.', 400, 'CONNECTOR_OPERATION_SECRET_INPUT');
  const result = operation.validateInput(input);
  if (result !== true && result !== undefined) throw new AppError(typeof result === 'string' ? result : 'La entrada de la operación no es válida.', 400, 'CONNECTOR_OPERATION_INPUT_INVALID');
  return operation;
};

module.exports = {
  CONNECTOR_STATUSES,
  CONNECTOR_CAPABILITIES,
  CONNECTOR_AUTH_TYPES,
  registerConnectorDefinition,
  getConnectorDefinition,
  listConnectorDefinitions,
  requireConnectorDefinition,
  validateConfiguration,
  validateCredentials,
  getOperationDefinition,
  validateOperationInput,
};
