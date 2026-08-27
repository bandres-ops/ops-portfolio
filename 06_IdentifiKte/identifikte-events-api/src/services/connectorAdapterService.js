const { AppError } = require('../middleware/errorHandler');
const { getConnectorDefinition, getOperationDefinition } = require('./connectorRegistry');

const execute = async ({ connectorKey, operation, input, credentials, installation, idempotencyKey, timeoutMs = 15_000 }) => {
  const definition = getConnectorDefinition(connectorKey);
  const operationDefinition = definition && getOperationDefinition(connectorKey, operation);
  if (!definition || !operationDefinition || typeof definition.adapter?.execute !== 'function') throw new AppError('El proveedor todavía no tiene una implementación disponible.', 501, 'CONNECTOR_NOT_AVAILABLE');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(Math.max(Number(timeoutMs) || 15_000, 1_000), 60_000));
  try {
    return await definition.adapter.execute({ operation, input, credentials, installation, idempotencyKey, signal: controller.signal });
  } catch (error) {
    if (error.name === 'AbortError') { error.classification = 'RETRYABLE'; error.code = 'CONNECTOR_TIMEOUT'; error.safeMessage = 'El proveedor no respondió a tiempo.'; }
    throw error;
  } finally { clearTimeout(timer); }
};

module.exports = { execute };
