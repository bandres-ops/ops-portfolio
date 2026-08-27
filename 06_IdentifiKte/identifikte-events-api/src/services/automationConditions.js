const { AppError } = require('../middleware/errorHandler');

const OPERATORS = Object.freeze({
  ENTITY: ['EQ', 'NEQ'], ENUM: ['EQ', 'NEQ', 'IN', 'NOT_IN'], NUMBER: ['EQ', 'GT', 'GTE', 'LT', 'LTE'], STRING: ['EQ', 'NEQ'],
});
const SEVERITY_RANK = Object.freeze({ LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 });
const FIELDS = {
  'vehicle.id': { id: 'vehicle.id', label: 'Vehículo', type: 'ENTITY', triggers: ['vehicle.offline', 'vehicle.online', 'vehicle.checkpoint_reached', 'vehicle.route_deviation', 'route.progress_reached'] },
  'vehicle.type': { id: 'vehicle.type', label: 'Tipo de vehículo', type: 'ENUM', values: ['BUS', 'VAN', 'CAR', 'MOTORCYCLE', 'AMBULANCE', 'TRUCK', 'SUPPORT', 'OTHER'], operators: ['EQ', 'IN'], triggers: ['vehicle.offline', 'vehicle.online', 'vehicle.checkpoint_reached', 'vehicle.route_deviation'] },
  'route.id': { id: 'route.id', label: 'Ruta', type: 'ENTITY', triggers: ['vehicle.route_deviation', 'vehicle.checkpoint_reached', 'route.progress_reached'] },
  'checkpoint.id': { id: 'checkpoint.id', label: 'Checkpoint', type: 'ENTITY', triggers: ['checkpoint.entered', 'vehicle.checkpoint_reached'] },
  'staff.id': { id: 'staff.id', label: 'Staff', type: 'ENTITY', triggers: ['staff.gps_lost', 'staff.gps_restored', 'checkpoint.entered'] },
  'staff.role': { id: 'staff.role', label: 'Rol del staff', type: 'ENUM', values: ['coordinator', 'checker', 'lead', 'kiosk'], operators: ['EQ', 'IN'], triggers: ['staff.gps_lost', 'staff.gps_restored', 'checkpoint.entered'] },
  'incident.id': { id: 'incident.id', label: 'Incidente', type: 'ENTITY', triggers: ['incident.created', 'incident.severity_changed', 'incident.resolved'] },
  'incident.type': { id: 'incident.type', label: 'Tipo de incidente', type: 'ENUM', values: ['MEDICAL', 'SECURITY', 'LOGISTICS', 'LOST_PERSON', 'VEHICLE', 'INFRASTRUCTURE', 'OTHER'], triggers: ['incident.created', 'incident.severity_changed', 'incident.resolved'] },
  'incident.severity': { id: 'incident.severity', label: 'Severidad', type: 'ENUM', values: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], operators: ['EQ', 'NEQ', 'GTE', 'LTE', 'GT', 'LT'], triggers: ['incident.created', 'incident.severity_changed', 'incident.resolved'] },
  'incident.previousSeverity': { id: 'incident.previousSeverity', label: 'Severidad anterior', type: 'ENUM', values: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], operators: ['EQ', 'NEQ', 'GTE', 'LTE', 'GT', 'LT'], triggers: ['incident.severity_changed'] },
  'route.progress': { id: 'route.progress', label: 'Progreso de ruta', type: 'NUMBER', triggers: ['route.progress_reached'] },
  distanceMeters: { id: 'distanceMeters', label: 'Distancia del desvío', type: 'NUMBER', triggers: ['vehicle.route_deviation'] },
};
Object.values(FIELDS).forEach((field) => { if (!field.operators) field.operators = OPERATORS[field.type]; });

const conditionValue = (reference, field) => ({
  'vehicle.id': reference.vehicleId,
  'vehicle.type': reference.vehicleType,
  'route.id': reference.routeId,
  'checkpoint.id': reference.checkpointId,
  'staff.id': reference.staffId,
  'staff.role': reference.staffRole,
  'incident.id': reference.incidentId,
  'incident.type': reference.incidentType,
  'incident.severity': reference.newSeverity || reference.severity,
  'incident.previousSeverity': reference.oldSeverity,
  'route.progress': reference.currentPercent,
  distanceMeters: reference.distanceMeters,
}[field]);

const validateConditions = (conditions = [], triggerType) => {
  if (!Array.isArray(conditions) || conditions.length > 10) throw new AppError('Una regla puede tener como máximo 10 condiciones', 400, 'INVALID_CONDITIONS');
  return conditions.map((condition, index) => {
    if (!condition || typeof condition !== 'object' || Array.isArray(condition)) throw new AppError(`La condición ${index + 1} no es válida`, 400, 'INVALID_CONDITION');
    const field = FIELDS[condition.field];
    if (!field || !field.triggers.includes(triggerType)) throw new AppError('El campo no está disponible para este trigger', 400, 'CONDITION_FIELD_UNAVAILABLE');
    if (!field.operators.includes(condition.operator)) throw new AppError('El operador no está permitido para este campo', 400, 'CONDITION_OPERATOR_UNSUPPORTED');
    const values = ['IN', 'NOT_IN'].includes(condition.operator) ? condition.value : [condition.value];
    if (!values.length || values.some((value) => value === null || value === undefined || (field.type === 'NUMBER' && (!Number.isFinite(Number(value)) || Math.abs(Number(value)) > 1000000000)))) throw new AppError('El valor de la condición no es válido', 400, 'CONDITION_VALUE_INVALID');
    if (field.type === 'NUMBER' && values.some((value) => !Number.isFinite(Number(value)))) throw new AppError('El valor debe ser numérico', 400, 'CONDITION_VALUE_INVALID');
    if (field.type === 'ENUM' && values.some((value) => typeof value !== 'string' || value.length > 80)) throw new AppError('El valor enumerado no es válido', 400, 'CONDITION_VALUE_INVALID');
    if (field.values && values.some((value) => !field.values.includes(String(value)))) throw new AppError('El valor enumerado no es válido', 400, 'CONDITION_VALUE_INVALID');
    if (field.type === 'ENTITY' && values.some((value) => typeof value !== 'string' || value.length > 100)) throw new AppError('La entidad seleccionada no es válida', 400, 'CONDITION_VALUE_INVALID');
    return { field: field.id, operator: condition.operator, value: ['IN', 'NOT_IN'].includes(condition.operator) ? values : condition.value };
  });
};

const compare = (actual, operator, expected, type) => {
  if (actual === undefined || actual === null) return false;
  if (type === 'NUMBER') { actual = Number(actual); expected = Number(expected); }
  if (type === 'ENUM' && ['GTE', 'LTE', 'GT', 'LT'].includes(operator)) { actual = SEVERITY_RANK[String(actual).toUpperCase()]; expected = SEVERITY_RANK[String(expected).toUpperCase()]; if (!actual || !expected) return false; }
  if (operator === 'EQ') return String(actual) === String(expected);
  if (operator === 'NEQ') return String(actual) !== String(expected);
  if (operator === 'IN' || operator === 'NOT_IN') { const match = expected.map(String).includes(String(actual)); return operator === 'IN' ? match : !match; }
  if (operator === 'GT') return actual > expected;
  if (operator === 'GTE') return actual >= expected;
  if (operator === 'LT') return actual < expected;
  if (operator === 'LTE') return actual <= expected;
  return false;
};

const conditionsMatch = (conditions = [], reference) => conditions.every((condition) => compare(conditionValue(reference || {}, condition.field), condition.operator, condition.value, FIELDS[condition.field].type));

module.exports = { FIELDS, OPERATORS, SEVERITY_RANK, validateConditions, conditionsMatch };
