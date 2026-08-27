const { AppError } = require('../middleware/errorHandler');
const { getTrigger, getAction } = require('./automationRegistry');

const asObject = (value, field) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AppError(`${field} debe ser un objeto`, 400, 'VALIDATION_ERROR');
  }
  return value;
};

const validateConfig = (definition, config, field) => {
  const value = asObject(config, field);
  for (const key of definition.configSchema.required || []) {
    if (value[key] === undefined || value[key] === null || value[key] === '') {
      throw new AppError(`Falta configurar ${key}`, 400, 'VALIDATION_ERROR');
    }
  }
  for (const key of definition.configSchema.positiveInteger || []) {
    if (!Number.isInteger(value[key]) || value[key] <= 0) {
      throw new AppError(`${key} debe ser un entero positivo`, 400, 'VALIDATION_ERROR');
    }
  }
  for (const key of definition.configSchema.percentage || []) {
    if (!Number.isInteger(value[key]) || value[key] < 1 || value[key] > 100) {
      throw new AppError(`${key} debe estar entre 1 y 100`, 400, 'VALIDATION_ERROR');
    }
  }
  for (const key of definition.configSchema.string || []) {
    if (typeof value[key] !== 'string' || !value[key].trim() || value[key].length > 255) {
      throw new AppError(`${key} no es válido`, 400, 'VALIDATION_ERROR');
    }
  }
  for (const [key, allowed] of Object.entries(definition.configSchema.allowedValues || {})) {
    if (!allowed.includes(value[key])) throw new AppError(`${key} no tiene un valor permitido`, 400, 'INVALID_RULE_CONFIG');
  }
  for (const [key, allowed] of Object.entries(definition.configSchema.arrayAllowedValues || {})) {
    if (!Array.isArray(value[key]) || value[key].length === 0 || value[key].some((item) => !allowed.includes(item))) {
      throw new AppError(`${key} no tiene valores permitidos`, 400, 'INVALID_RULE_CONFIG');
    }
  }
  const allowedKeys = new Set([
    ...(definition.configSchema.required || []),
    ...Object.keys(definition.configSchema.allowedValues || {}),
    ...(definition.configSchema.positiveInteger || []),
    ...(definition.configSchema.percentage || []),
    ...(definition.configSchema.string || []),
    ...(Object.keys(definition.configSchema.arrayAllowedValues || {})),
  ]);
  if (definition.configSchema.allowedKeys && Object.keys(value).some((key) => !allowedKeys.has(key))) {
    throw new AppError(`${field} contiene campos no permitidos`, 400, 'INVALID_RULE_CONFIG');
  }
  return value;
};

const validateRuleDefinition = ({ triggerType, triggerConfig, actionType, actionConfig }) => {
  const trigger = getTrigger(triggerType);
  if (!trigger) throw new AppError('Trigger no soportado', 400, 'UNSUPPORTED_TRIGGER');
  const action = getAction(actionType);
  if (!action || !trigger.supportedActions.includes(actionType)) {
    throw new AppError('Acción no soportada para este trigger', 400, 'UNSUPPORTED_ACTION');
  }
  if (trigger.status !== 'ACTIVE' || action.status !== 'ACTIVE') {
    throw new AppError('Esta automatización todavía no está disponible', 409, 'AUTOMATION_NOT_AVAILABLE');
  }
  return {
    trigger,
    action,
    triggerConfig: validateConfig(trigger, triggerConfig, 'trigger_config'),
    actionConfig: asObject(actionConfig, 'action_config'),
  };
};

module.exports = { validateRuleDefinition };
