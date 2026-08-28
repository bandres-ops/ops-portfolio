const { AppError } = require('../middleware/errorHandler');

const MAX_CONDITION_DEPTH = 5;
const MAX_PREDICATES = 50;
const MAX_GROUPS = 25;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,99}$/;
const OPERATORS = Object.freeze({
  ENTITY: ['EQ', 'NEQ', 'IN', 'NOT_IN'], ENUM: ['EQ', 'NEQ', 'IN', 'NOT_IN'],
  NUMBER: ['EQ', 'NEQ', 'GT', 'GTE', 'LT', 'LTE'], STRING: ['EQ', 'NEQ'], BOOLEAN: ['EQ', 'NEQ'],
});
const SEVERITY_RANK = Object.freeze({ LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 });
const allOperationalTriggers = ['CHECKPOINT_REACHED', 'checkpoint.entered', 'STAFF_GPS_LOST', 'staff.gps_lost', 'STAFF_GPS_RESTORED', 'staff.gps_restored', 'incident.created', 'incident.severity_changed', 'incident.resolved', 'vehicle.offline', 'vehicle.online', 'vehicle.checkpoint_reached', 'vehicle.destination_reached', 'vehicle.route_deviation', 'route.progress_reached'];
const paymentTriggers = ['PAYMENT_PENDING_TOO_LONG', 'REFUND_OR_CHARGEBACK'];
const capacityTriggers = ['CAPACITY_THRESHOLD_REACHED', 'REMAINING_CAPACITY_THRESHOLD'];
const FIELDS = {
  'event.id': { id: 'event.id', label: 'Evento', type: 'ENTITY', source: 'trigger', triggers: [...allOperationalTriggers, ...paymentTriggers] },
  'event.status': { id: 'event.status', label: 'Estado del evento', type: 'ENUM', values: ['draft', 'published', 'active', 'finished', 'cancelled', 'archived'], source: 'trigger', triggers: [...allOperationalTriggers, ...paymentTriggers] },
  'payment.status': { id: 'payment.status', label: 'Estado del pago', type: 'ENUM', values: ['pending', 'approved', 'rejected', 'refunded', 'charged_back'], source: 'trigger', triggers: paymentTriggers },
  'payment.amount': { id: 'payment.amount', label: 'Importe del pago', type: 'NUMBER', source: 'trigger', triggers: paymentTriggers },
  'payment.currency': { id: 'payment.currency', label: 'Moneda del pago', type: 'ENUM', values: ['ARS', 'USD', 'EUR'], source: 'trigger', triggers: paymentTriggers },
  'payment.method': { id: 'payment.method', label: 'Método de pago', type: 'STRING', source: 'trigger', triggers: paymentTriggers },
  'capacity.percentage': { id: 'capacity.percentage', label: 'Porcentaje de capacidad', type: 'NUMBER', source: 'trigger', triggers: capacityTriggers },
  'capacity.remaining': { id: 'capacity.remaining', label: 'Cupos restantes', type: 'NUMBER', source: 'trigger', triggers: capacityTriggers },
  'vehicle.id': { id: 'vehicle.id', label: 'Vehículo', type: 'ENTITY', source: 'trigger', triggers: ['vehicle.offline', 'vehicle.online', 'vehicle.checkpoint_reached', 'vehicle.destination_reached', 'vehicle.route_deviation', 'route.progress_reached'] },
  'vehicle.type': { id: 'vehicle.type', label: 'Tipo de vehículo', type: 'ENUM', values: ['BUS', 'VAN', 'CAR', 'MOTORCYCLE', 'AMBULANCE', 'TRUCK', 'SUPPORT', 'OTHER'], source: 'trigger', triggers: ['vehicle.offline', 'vehicle.online', 'vehicle.checkpoint_reached', 'vehicle.destination_reached', 'vehicle.route_deviation'] },
  'vehicle.status': { id: 'vehicle.status', label: 'Estado del vehículo', type: 'ENUM', values: ['ACTIVE', 'INACTIVE', 'OUT_OF_SERVICE'], source: 'trigger', triggers: ['vehicle.offline', 'vehicle.online', 'vehicle.checkpoint_reached', 'vehicle.destination_reached', 'vehicle.route_deviation'] },
  'route.id': { id: 'route.id', label: 'Ruta', type: 'ENTITY', source: 'trigger', triggers: ['vehicle.route_deviation', 'vehicle.checkpoint_reached', 'vehicle.destination_reached', 'route.progress_reached'] },
  'route.progress': { id: 'route.progress', label: 'Progreso de ruta', type: 'NUMBER', source: 'trigger', triggers: ['route.progress_reached'] },
  'checkpoint.id': { id: 'checkpoint.id', label: 'Checkpoint', type: 'ENTITY', source: 'trigger', triggers: ['checkpoint.entered', 'vehicle.checkpoint_reached', 'vehicle.destination_reached'] },
  'checkpoint.type': { id: 'checkpoint.type', label: 'Tipo de checkpoint', type: 'STRING', source: 'trigger', triggers: ['checkpoint.entered', 'vehicle.checkpoint_reached', 'vehicle.destination_reached'] },
  'staff.id': { id: 'staff.id', label: 'Staff', type: 'ENTITY', source: 'trigger', triggers: ['STAFF_GPS_LOST', 'staff.gps_lost', 'STAFF_GPS_RESTORED', 'staff.gps_restored', 'checkpoint.entered'] },
  'staff.role': { id: 'staff.role', label: 'Rol del staff', type: 'ENUM', values: ['coordinator', 'checker', 'lead', 'kiosk'], source: 'trigger', triggers: ['STAFF_GPS_LOST', 'staff.gps_lost', 'STAFF_GPS_RESTORED', 'staff.gps_restored', 'checkpoint.entered'] },
  'incident.id': { id: 'incident.id', label: 'Incidente', type: 'ENTITY', source: 'trigger', triggers: ['incident.created', 'incident.severity_changed', 'incident.resolved'] },
  'incident.type': { id: 'incident.type', label: 'Tipo de incidente', type: 'ENUM', values: ['MEDICAL', 'SECURITY', 'LOGISTICS', 'LOST_PERSON', 'VEHICLE', 'INFRASTRUCTURE', 'OTHER'], source: 'trigger', triggers: ['incident.created', 'incident.severity_changed', 'incident.resolved'] },
  'incident.status': { id: 'incident.status', label: 'Estado del incidente', type: 'ENUM', values: ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED'], source: 'trigger', triggers: ['incident.created', 'incident.severity_changed', 'incident.resolved'] },
  'incident.severity': { id: 'incident.severity', label: 'Severidad', type: 'ENUM', values: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], operators: ['EQ', 'NEQ', 'IN', 'NOT_IN', 'GTE', 'LTE', 'GT', 'LT'], source: 'trigger', triggers: ['incident.created', 'incident.severity_changed', 'incident.resolved'] },
  'incident.previousSeverity': { id: 'incident.previousSeverity', label: 'Severidad anterior', type: 'ENUM', values: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], operators: ['EQ', 'NEQ', 'IN', 'NOT_IN', 'GTE', 'LTE', 'GT', 'LT'], source: 'trigger', triggers: ['incident.severity_changed'] },
  distanceMeters: { id: 'distanceMeters', label: 'Distancia del desvío', type: 'NUMBER', source: 'trigger', triggers: ['vehicle.route_deviation'] },
};
Object.values(FIELDS).forEach((field) => { field.operators = field.operators || OPERATORS[field.type]; field.allowedOperators = field.operators; field.triggerCompatibility = field.triggers; });

const valueForField = (reference = {}, field) => ({
  'event.id': reference.eventId || reference.event_id, 'event.status': reference.eventStatus || reference.event_status,
  'payment.status': reference.paymentStatus || reference.status, 'payment.amount': reference.amount,
  'payment.currency': reference.currency, 'payment.method': reference.paymentMethod || reference.method,
  'capacity.percentage': reference.currentUsage ?? reference.percentage, 'capacity.remaining': reference.currentRemaining ?? reference.remaining,
  'vehicle.id': reference.vehicleId, 'vehicle.type': reference.vehicleType, 'vehicle.status': reference.vehicleStatus,
  'route.id': reference.routeId, 'route.progress': reference.currentPercent, 'checkpoint.id': reference.checkpointId,
  'checkpoint.type': reference.checkpointType, 'staff.id': reference.staffId, 'staff.role': reference.staffRole,
  'incident.id': reference.incidentId, 'incident.type': reference.incidentType, 'incident.status': reference.incidentStatus,
  'incident.severity': reference.newSeverity || reference.severity, 'incident.previousSeverity': reference.oldSeverity,
  distanceMeters: reference.distanceMeters,
}[field]);
const asValues = (condition) => ['IN', 'NOT_IN'].includes(condition.operator) ? condition.value : [condition.value];
const validatePredicate = (condition, triggerType, index = 0, strictTypes = true) => {
  if (!condition || typeof condition !== 'object' || Array.isArray(condition)) throw new AppError(`La condición ${index + 1} no es válida`, 400, 'INVALID_CONDITION');
  const field = FIELDS[condition.field];
  if (!field || !field.triggers.includes(triggerType)) throw new AppError('El campo no está disponible para este trigger', 400, 'CONDITION_FIELD_UNAVAILABLE');
  if (Object.keys(condition).some((key) => !['field', 'operator', 'value'].includes(key))) throw new AppError('La condición contiene campos no permitidos', 400, 'INVALID_CONDITION');
  if (!field.operators.includes(condition.operator)) throw new AppError('El operador no está permitido para este campo', 400, 'CONDITION_OPERATOR_UNSUPPORTED');
  const values = asValues(condition);
  if (!Array.isArray(values) || values.length === 0 || values.length > MAX_PREDICATES || values.some((value) => value === null || value === undefined)) throw new AppError('El valor de la condición no es válido', 400, 'CONDITION_VALUE_INVALID');
  if (field.type === 'NUMBER' && values.some((value) => (strictTypes ? typeof value !== 'number' : !Number.isFinite(Number(value))) || !Number.isFinite(Number(value)) || Math.abs(Number(value)) > 1000000000)) throw new AppError('El valor debe ser numérico', 400, 'CONDITION_VALUE_INVALID');
  if (field.type === 'ENUM' && values.some((value) => typeof value !== 'string' || value.length > 80 || (field.values && !field.values.includes(value)))) throw new AppError('El valor enumerado no es válido', 400, 'CONDITION_VALUE_INVALID');
  if (['ENTITY', 'STRING'].includes(field.type) && values.some((value) => typeof value !== 'string' || value.length > 100 || (field.type === 'ENTITY' && !ID_RE.test(value)))) throw new AppError('La entidad seleccionada no es válida', 400, 'CONDITION_VALUE_INVALID');
  const normalizedValues = field.type === 'NUMBER' ? values.map(Number) : values;
  return { type: 'predicate', field: field.id, operator: condition.operator, value: ['IN', 'NOT_IN'].includes(condition.operator) ? normalizedValues : normalizedValues[0] };
};
const hasAdvancedTree = (tree) => tree?.type === 'group' && (tree.operator === 'OR' || tree.children.some((child) => child.type === 'group' || hasAdvancedTree(child)));
const normalizeConditionTree = (tree, triggerType, { allowLegacy = true } = {}) => {
  if (tree === null || tree === undefined) return { tree: { type: 'group', operator: 'AND', children: [] }, advanced: false, predicates: 0, groups: 1 };
  if (allowLegacy && Array.isArray(tree)) { const predicates = tree.map((condition, index) => validatePredicate(condition, triggerType, index, false)); return { tree: { type: 'group', operator: 'AND', children: predicates }, advanced: false, predicates: predicates.length, groups: 1 }; }
  const counts = { predicates: 0, groups: 0 };
  const visit = (node, depth, index) => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) throw new AppError('El árbol de condiciones no es válido', 400, 'INVALID_CONDITIONS');
    if (node.type === 'predicate') { counts.predicates += 1; if (counts.predicates > MAX_PREDICATES) throw new AppError(`Una regla puede tener como máximo ${MAX_PREDICATES} predicados`, 400, 'INVALID_CONDITIONS'); const { type: _type, ...predicate } = node; return validatePredicate(predicate, triggerType, index); }
    if (node.type !== 'group' || !['AND', 'OR'].includes(node.operator) || Object.keys(node).some((key) => !['type', 'operator', 'children'].includes(key)) || !Array.isArray(node.children)) throw new AppError('El grupo de condiciones no es válido', 400, 'INVALID_CONDITIONS');
    counts.groups += 1; if (counts.groups > MAX_GROUPS) throw new AppError(`Una regla puede tener como máximo ${MAX_GROUPS} grupos`, 400, 'INVALID_CONDITIONS');
    if (depth > MAX_CONDITION_DEPTH) throw new AppError(`La profundidad máxima de condiciones es ${MAX_CONDITION_DEPTH}`, 400, 'CONDITION_DEPTH_EXCEEDED');
    return { type: 'group', operator: node.operator, children: node.children.map((child, childIndex) => visit(child, depth + 1, childIndex)) };
  };
  const normalized = visit(tree, 1, 0); return { tree: normalized, advanced: hasAdvancedTree(normalized), predicates: counts.predicates, groups: counts.groups };
};
const flattenPredicates = (tree, output = []) => { if (tree?.type === 'predicate') output.push(tree); else if (tree?.children) tree.children.forEach((child) => flattenPredicates(child, output)); return output; };
const validateConditions = (conditions = [], triggerType) => normalizeConditionTree(conditions, triggerType).tree.children;
const compare = (actual, operator, expected, type) => {
  if (actual === undefined || actual === null) return false;
  if (type === 'NUMBER' && (typeof actual !== 'number' || typeof expected !== 'number')) return false;
  if (type === 'ENUM' && ['GTE', 'LTE', 'GT', 'LT'].includes(operator)) { actual = SEVERITY_RANK[String(actual).toUpperCase()]; expected = SEVERITY_RANK[String(expected).toUpperCase()]; if (!actual || !expected) return false; }
  if (operator === 'EQ') return type === 'NUMBER' ? actual === expected : String(actual) === String(expected);
  if (operator === 'NEQ') return type === 'NUMBER' ? actual !== expected : String(actual) !== String(expected);
  if (operator === 'IN' || operator === 'NOT_IN') { const match = expected.map(String).includes(String(actual)); return operator === 'IN' ? match : !match; }
  if (operator === 'GT') return actual > expected; if (operator === 'GTE') return actual >= expected; if (operator === 'LT') return actual < expected; if (operator === 'LTE') return actual <= expected; return false;
};
const evaluateNode = (node, reference) => node.type === 'predicate' ? (!FIELDS[node.field] ? false : compare(valueForField(reference, node.field), node.operator, node.value, FIELDS[node.field].type)) : node.operator === 'AND' ? node.children.every((child) => evaluateNode(child, reference)) : node.children.some((child) => evaluateNode(child, reference));
const evaluateConditionTree = (tree, executionContext = {}) => { const normalized = normalizeConditionTree(tree, executionContext.triggerType || ''); const matched = evaluateNode(normalized.tree, executionContext); return { matched, evaluatedAt: new Date().toISOString(), summary: normalized.tree.children.length ? (matched ? 'Las condiciones se cumplieron.' : 'Las condiciones no se cumplieron.') : 'Sin condiciones: coincide todo.' }; };
const conditionsMatch = (conditions = [], reference = {}) => {
  if (Array.isArray(conditions)) {
    const legacyTree = { type: 'group', operator: 'AND', children: conditions.map((condition) => ({ type: 'predicate', ...condition })) };
    return evaluateNode(legacyTree, reference);
  }
  return evaluateNode(normalizeConditionTree(conditions, reference.triggerType || 'incident.created').tree, reference);
};
const listConditionCapabilities = (triggerType = null) => Object.values(FIELDS).filter((field) => !triggerType || field.triggers.includes(triggerType)).map(({ id, label, type, values, source, operators, triggers }) => ({ id, label, dataType: type, values, source, allowedOperators: operators, triggerCompatibility: triggers }));

module.exports = { FIELDS, OPERATORS, SEVERITY_RANK, MAX_CONDITION_DEPTH, MAX_PREDICATES, MAX_GROUPS, validateConditions, normalizeConditionTree, evaluateConditionTree, conditionsMatch, flattenPredicates, listConditionCapabilities, hasAdvancedTree };
