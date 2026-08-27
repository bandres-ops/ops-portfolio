const { AppError } = require('../middleware/errorHandler');
const { getTrigger, getAction } = require('./automationRegistry');
const { normalizeConditionTree } = require('./automationConditions');
const { MAX_DELAY_STEPS, MAX_PLAN_STEPS, validateDelay } = require('./automationDelays');
const { validateRecipients } = require('./automationRecipients');

const MAX_ACTION_STEPS = 20;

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
  for (const key of definition.configSchema.optionalString || []) {
    if (value[key] !== undefined && (typeof value[key] !== 'string' || value[key].length > 2000)) {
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
    ...(definition.configSchema.optionalString || []),
    ...(Object.keys(definition.configSchema.arrayAllowedValues || {})),
    ...(definition.configSchema.allowedKeys || []),
  ]);
  if (definition.configSchema.allowedKeys && Object.keys(value).some((key) => !allowedKeys.has(key))) {
    throw new AppError(`${field} contiene campos no permitidos`, 400, 'INVALID_RULE_CONFIG');
  }
  return value;
};

const validateRuleDefinition = ({ triggerType, triggerConfig, actionType, actionConfig, actions, steps, conditions = [], conditionTree }) => {
  const trigger = getTrigger(triggerType);
  if (!trigger) throw new AppError('Trigger no soportado', 400, 'UNSUPPORTED_TRIGGER');
  const rawActions = actions === undefined
    ? [{ id: 'action-0', type: actionType, config: actionConfig }]
    : actions;
  if (!Array.isArray(rawActions) || rawActions.length < 1 || rawActions.length > MAX_ACTION_STEPS) {
    throw new AppError(`Una automatización debe tener entre 1 y ${MAX_ACTION_STEPS} acciones`, 400, 'INVALID_ACTIONS');
  }
  const validatedActions = rawActions.map((item, index) => {
    const type = item?.type || item?.actionType;
    const config = item?.config === undefined ? item?.actionConfig : item.config;
    const action = getAction(type);
    if (!action || (!trigger.supportedActions.includes(type) && type !== 'SEND_WEBHOOK')) throw new AppError('Acción no soportada para este trigger', 400, 'UNSUPPORTED_ACTION');
    if (action.status !== 'ACTIVE') throw new AppError('Esta acción todavía no está disponible', 409, 'AUTOMATION_NOT_AVAILABLE');
    const legacyGeneratedConfig = action.code === 'CREATE_INTERNAL_ALERT'
      && ['CAPACITY_THRESHOLD_REACHED', 'REMAINING_CAPACITY_THRESHOLD', 'CHECKPOINT_REACHED', 'STAFF_GPS_LOST', 'REFUND_OR_CHARGEBACK'].includes(trigger.code)
      && (!config || Object.keys(config).length === 0);
    const validatedConfig = legacyGeneratedConfig ? {} : action.configSchema ? validateConfig(action, config || {}, `actions[${index}].config`) : asObject(config || {}, `actions[${index}].config`);
    if (validatedConfig.recipients !== undefined) validateRecipients(validatedConfig.recipients, { allowCustomEmails: action.code === 'SEND_EMAIL', field: `actions[${index}].config.recipients` });
    return { id: String(item?.id || `action-${index}`).slice(0, 80), type: action.code, config: validatedConfig };
  });
  if (new Set(validatedActions.map((item) => item.id)).size !== validatedActions.length) throw new AppError('Las acciones deben tener identificadores únicos', 400, 'INVALID_ACTIONS');
  if (trigger.status !== 'ACTIVE') {
    throw new AppError('Esta automatización todavía no está disponible', 409, 'AUTOMATION_NOT_AVAILABLE');
  }
  if (trigger.code === 'incident.created' && validatedActions.some((item) => item.type === 'CREATE_INCIDENT')) {
    throw new AppError('Una automatización de incidente no puede crear otro incidente', 400, 'AUTOMATION_RECURSION_UNSAFE');
  }
  const normalizedConditions = normalizeConditionTree(conditionTree === undefined ? conditions : conditionTree, trigger.code);
  const rawSteps = steps === undefined ? rawActions.map((item, index) => ({ id: String(item?.id || `action-${index}`).slice(0, 80), type: 'ACTION', action: item })) : steps;
  if (!Array.isArray(rawSteps) || rawSteps.length < 1 || rawSteps.length > MAX_PLAN_STEPS) throw new AppError(`El plan debe tener entre 1 y ${MAX_PLAN_STEPS} pasos`, 400, 'INVALID_EXECUTION_PLAN');
  let delayCount = 0;
  const stepIds = new Set();
  const plan = rawSteps.map((step, index) => {
    const stepId = String(step?.id || `${step?.type === 'DELAY' ? 'delay' : 'action'}-${index}`).slice(0, 80);
    if (stepIds.has(stepId)) throw new AppError('El plan contiene identificadores de paso duplicados', 400, 'INVALID_EXECUTION_PLAN');
    stepIds.add(stepId);
    if (step?.type === 'DELAY') { delayCount += 1; if (delayCount > MAX_DELAY_STEPS) throw new AppError(`Una regla puede tener como máximo ${MAX_DELAY_STEPS} esperas`, 400, 'DELAY_LIMIT_EXCEEDED'); return { id: stepId, type: 'DELAY', delay: validateDelay(step.delay, index) }; }
    if (step?.type !== 'ACTION') throw new AppError('El tipo de paso no está permitido', 400, 'INVALID_EXECUTION_PLAN');
    const action = step.action || step;
    const validatedAction = validatedActions.find((item) => item.id === String(action?.id || `action-${index}`).slice(0, 80)) || validatedActions[index];
    if (!validatedAction || validatedAction.type !== (action?.type || action?.actionType) || (action?.config && JSON.stringify(validatedAction.config) !== JSON.stringify(action.config))) throw new AppError('El paso de acción no es válido', 400, 'INVALID_EXECUTION_PLAN');
    return { id: stepId, type: 'ACTION', action: validatedAction };
  });
  if (!plan.some((step) => step.type === 'ACTION')) throw new AppError('El plan debe contener al menos una acción', 400, 'INVALID_EXECUTION_PLAN');
  if (plan[plan.length - 1].type === 'DELAY') throw new AppError('El plan no puede terminar con una espera', 400, 'INVALID_EXECUTION_PLAN');
  const requiredFeatures = [...new Set(validatedActions.map((item) => getAction(item.type)?.requiredFeature).filter(Boolean))];
  return {
    trigger,
    triggerConfig: validateConfig(trigger, triggerConfig, 'trigger_config'),
    conditions: normalizedConditions.tree.children,
    conditionTree: normalizedConditions.tree,
    advancedConditions: normalizedConditions.advanced,
    hasDelays: delayCount > 0,
    executionPlan: plan,
    requiredFeatures,
    action: getAction(validatedActions[0].type),
    actionConfig: validatedActions.length === 1 ? validatedActions[0].config : { actions: validatedActions },
    actions: validatedActions,
  };
};

module.exports = { validateRuleDefinition };
