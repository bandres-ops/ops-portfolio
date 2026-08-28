const { AppError } = require('../middleware/errorHandler');

const WEBHOOK_EVENT_TYPES = Object.freeze({
  INCIDENT_CREATED: 'incident.created',
  INCIDENT_RESOLVED: 'incident.resolved',
  CHECKPOINT_REACHED: 'checkpoint.reached',
  VEHICLE_OFFLINE: 'vehicle.offline',
  TICKET_TRANSFERRED: 'ticket.transferred',
});

const REGISTRY = Object.freeze([
  { type: WEBHOOK_EVENT_TYPES.INCIDENT_CREATED, label: 'Incidente creado', description: 'Se creó un incidente operativo.', sourceType: 'INCIDENT_CREATED' },
  { type: WEBHOOK_EVENT_TYPES.INCIDENT_RESOLVED, label: 'Incidente resuelto', description: 'Se resolvió un incidente operativo.', sourceType: 'INCIDENT_RESOLVED' },
  { type: WEBHOOK_EVENT_TYPES.CHECKPOINT_REACHED, label: 'Checkpoint alcanzado', description: 'Un miembro del staff alcanzó un checkpoint.', sourceType: 'CHECKPOINT_REACHED' },
  { type: WEBHOOK_EVENT_TYPES.VEHICLE_OFFLINE, label: 'Vehículo sin señal', description: 'Un vehículo dejó de reportar ubicación.', sourceType: 'VEHICLE_OFFLINE' },
  { type: WEBHOOK_EVENT_TYPES.TICKET_TRANSFERRED, label: 'Entrada transferida', description: 'Se completó una transferencia de entrada.', sourceType: 'TICKET_TRANSFERRED' },
]);

const registryByType = new Map(REGISTRY.map((entry) => [entry.type, entry]));
const listWebhookEventTypes = () => REGISTRY.map((entry) => ({ ...entry, payloadVersion: '1' }));

const assertSupportedEventTypes = (eventTypes = []) => {
  if (!Array.isArray(eventTypes) || eventTypes.length === 0 || eventTypes.length > REGISTRY.length) {
    throw new AppError('Selecciona al menos un evento de webhook válido.', 400, 'WEBHOOK_EVENTS_REQUIRED');
  }
  const unique = [...new Set(eventTypes.map((value) => String(value).trim()))];
  if (unique.some((type) => !registryByType.has(type))) {
    throw new AppError('Uno de los eventos seleccionados no está disponible.', 400, 'WEBHOOK_EVENT_UNSUPPORTED');
  }
  return unique;
};

const safeValue = (value) => (value === undefined ? null : value);
const serializeOperationalEvent = (event) => {
  const entry = REGISTRY.find((candidate) => candidate.sourceType === event.type);
  if (!entry) throw new AppError('El evento operacional no está habilitado para webhooks.', 400, 'WEBHOOK_EVENT_UNSUPPORTED');
  const metadata = event.metadata && typeof event.metadata === 'object' ? event.metadata : {};
  const data = {
    source_event_id: event.id,
    event_id: event.event_id,
    occurred_at: event.occurred_at,
  };
  if (event.type.startsWith('INCIDENT_')) {
    Object.assign(data, { incident_id: event.source_entity_id, status: safeValue(metadata.status), severity: safeValue(metadata.severity) });
  } else if (event.type === 'CHECKPOINT_REACHED') {
    Object.assign(data, { checkpoint_id: event.checkpoint_id, staff_id: event.actor_staff_id });
  } else if (event.type === 'VEHICLE_OFFLINE') {
    Object.assign(data, { vehicle_id: event.source_entity_id, offline_since: safeValue(metadata.offlineSince || metadata.offline_since) });
  } else if (event.type === 'TICKET_TRANSFERRED') {
    Object.assign(data, {
      registration_id: event.source_entity_id,
      transfer_id: safeValue(metadata.transferId || metadata.transfer_id),
      from_holder: safeValue(metadata.fromHolder || metadata.from_holder),
      to_holder: safeValue(metadata.toHolder || metadata.to_holder),
    });
  }
  return { id: event.id, type: entry.type, version: '1', created_at: event.occurred_at, organization_id: event.organization_id, data };
};

module.exports = { WEBHOOK_EVENT_TYPES, listWebhookEventTypes, assertSupportedEventTypes, serializeOperationalEvent };
