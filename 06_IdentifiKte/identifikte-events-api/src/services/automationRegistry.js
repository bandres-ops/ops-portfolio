const CATEGORIES = Object.freeze({
  COMMUNICATION: 'COMMUNICATION',
  CAPACITY: 'CAPACITY',
  OPERATIONS: 'OPERATIONS',
  PAYMENTS: 'PAYMENTS',
});

const STATUS = Object.freeze({
  ACTIVE: 'ACTIVE',
  PLANNED: 'PLANNED',
});

const TRIGGERS = Object.freeze({
  PAYMENT_PENDING_TOO_LONG: { code: 'PAYMENT_PENDING_TOO_LONG', label: 'Pago pendiente durante un período', category: CATEGORIES.COMMUNICATION, status: STATUS.ACTIVE, configSchema: { required: ['minutes'], allowedValues: { minutes: [30, 60, 180, 360, 720, 1440] } }, executionMode: 'SCHEDULED', supportedActions: ['SEND_EMAIL'] },
  EVENT_STARTS_IN: { code: 'EVENT_STARTS_IN', label: 'El evento comienza en', category: CATEGORIES.COMMUNICATION, status: STATUS.ACTIVE, configSchema: { required: ['hours_before'], allowedValues: { hours_before: [1, 6, 12, 24, 48] } }, executionMode: 'SCHEDULED', supportedActions: ['SEND_EMAIL'] },
  EVENT_FINISHED: { code: 'EVENT_FINISHED', label: 'El evento terminó', category: CATEGORIES.COMMUNICATION, status: STATUS.ACTIVE, configSchema: { required: ['delay_hours'], allowedValues: { delay_hours: [0, 1, 6, 24] } }, executionMode: 'SCHEDULED', supportedActions: ['SEND_EMAIL'] },
  CAPACITY_THRESHOLD_REACHED: { code: 'CAPACITY_THRESHOLD_REACHED', label: 'El evento alcanza un porcentaje de capacidad', category: CATEGORIES.CAPACITY, status: STATUS.ACTIVE, configSchema: { required: ['percentage'], allowedValues: { percentage: [50, 75, 90, 100] }, percentage: ['percentage'] }, executionMode: 'EVENT', supportedActions: ['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
  REMAINING_CAPACITY_THRESHOLD: { code: 'REMAINING_CAPACITY_THRESHOLD', label: 'Quedan menos de ciertos cupos', category: CATEGORIES.CAPACITY, status: STATUS.ACTIVE, configSchema: { required: ['remaining'], positiveInteger: ['remaining'] }, executionMode: 'EVENT', supportedActions: ['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
  CHECKPOINT_REACHED: { code: 'CHECKPOINT_REACHED', label: 'Staff alcanza un checkpoint', category: CATEGORIES.OPERATIONS, status: STATUS.ACTIVE, configSchema: { required: ['scope'], allowedValues: { scope: ['ALL_CHECKPOINTS', 'SPECIFIC_CHECKPOINT'] }, string: ['scope'] }, executionMode: 'EVENT', supportedActions: ['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
  STAFF_GPS_LOST: { code: 'STAFF_GPS_LOST', label: 'Staff pierde GPS durante un período', category: CATEGORIES.OPERATIONS, status: STATUS.ACTIVE, configSchema: { required: ['minutes_without_signal'], allowedValues: { minutes_without_signal: [5, 10, 15] }, positiveInteger: ['minutes_without_signal'] }, executionMode: 'SCHEDULED', supportedActions: ['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
  CHECKPOINT_ENTERED: { code: 'checkpoint.entered', label: 'Entrada a checkpoint', category: CATEGORIES.OPERATIONS, status: STATUS.ACTIVE, configSchema: { required: [], allowedKeys: [] }, executionMode: 'EVENT', supportedActions: ['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
  STAFF_GPS_RESTORED: { code: 'staff.gps_restored', label: 'GPS de staff restaurado', category: CATEGORIES.OPERATIONS, status: STATUS.ACTIVE, configSchema: { required: [], allowedKeys: [] }, executionMode: 'EVENT', supportedActions: ['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
  INCIDENT_CREATED: { code: 'incident.created', label: 'Incidente creado', category: CATEGORIES.OPERATIONS, status: STATUS.ACTIVE, configSchema: { required: [], allowedKeys: [] }, executionMode: 'EVENT', supportedActions: ['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
  INCIDENT_SEVERITY_CHANGED: { code: 'incident.severity_changed', label: 'Severidad de incidente modificada', category: CATEGORIES.OPERATIONS, status: STATUS.ACTIVE, configSchema: { required: [], allowedKeys: [] }, executionMode: 'EVENT', supportedActions: ['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
  INCIDENT_RESOLVED: { code: 'incident.resolved', label: 'Incidente resuelto', category: CATEGORIES.OPERATIONS, status: STATUS.ACTIVE, configSchema: { required: [], allowedKeys: [] }, executionMode: 'EVENT', supportedActions: ['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
  VEHICLE_OFFLINE: { code: 'vehicle.offline', label: 'Vehículo sin señal', category: CATEGORIES.OPERATIONS, status: STATUS.ACTIVE, configSchema: { required: [], allowedKeys: [] }, executionMode: 'EVENT', supportedActions: ['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
  VEHICLE_ONLINE: { code: 'vehicle.online', label: 'Vehículo vuelve a estar en línea', category: CATEGORIES.OPERATIONS, status: STATUS.ACTIVE, configSchema: { required: [], allowedKeys: [] }, executionMode: 'EVENT', supportedActions: ['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
  VEHICLE_CHECKPOINT_REACHED: { code: 'vehicle.checkpoint_reached', label: 'Vehículo alcanza checkpoint', category: CATEGORIES.OPERATIONS, status: STATUS.ACTIVE, configSchema: { required: [], allowedKeys: [] }, executionMode: 'EVENT', supportedActions: ['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
  VEHICLE_ROUTE_DEVIATION: { code: 'vehicle.route_deviation', label: 'Vehículo se desvía de la ruta', category: CATEGORIES.OPERATIONS, status: STATUS.ACTIVE, configSchema: { required: [], allowedKeys: [] }, executionMode: 'EVENT', supportedActions: ['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
  ROUTE_PROGRESS_REACHED: { code: 'route.progress_reached', label: 'Progreso de ruta alcanzado', category: CATEGORIES.OPERATIONS, status: STATUS.ACTIVE, configSchema: { required: ['thresholdPercent'], allowedValues: { thresholdPercent: [25, 50, 75, 100] }, percentage: ['thresholdPercent'] }, executionMode: 'EVENT', supportedActions: ['CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
  REFUND_OR_CHARGEBACK: { code: 'REFUND_OR_CHARGEBACK', label: 'Refund o chargeback', category: CATEGORIES.PAYMENTS, status: STATUS.ACTIVE, configSchema: { required: ['transitions'], arrayAllowedValues: { transitions: ['REFUND', 'CHARGEBACK'] } }, executionMode: 'EVENT', supportedActions: ['SEND_EMAIL', 'CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS'] },
});

const ACTIONS = Object.freeze({
  SEND_EMAIL: { code: 'SEND_EMAIL', label: 'Enviar email', status: STATUS.ACTIVE },
  CREATE_INTERNAL_ALERT: { code: 'CREATE_INTERNAL_ALERT', label: 'Crear alerta interna', status: STATUS.ACTIVE },
  NOTIFY_ADMINS: { code: 'NOTIFY_ADMINS', label: 'Notificar administradores', status: STATUS.ACTIVE },
  NOTIFY_COORDINATORS: { code: 'NOTIFY_COORDINATORS', label: 'Notificar coordinadores', status: STATUS.PLANNED },
});

const listTriggerCatalog = () => Object.values(TRIGGERS).map((entry) => ({ ...entry }));
const listActionCatalog = () => Object.values(ACTIONS).map((entry) => ({ ...entry }));
const getTrigger = (code) => TRIGGERS[code] || null;
const getAction = (code) => ACTIONS[code] || null;

module.exports = { CATEGORIES, STATUS, TRIGGERS, ACTIONS, listTriggerCatalog, listActionCatalog, getTrigger, getAction };
