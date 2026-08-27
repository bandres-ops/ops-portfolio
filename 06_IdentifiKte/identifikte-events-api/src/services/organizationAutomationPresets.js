const { getTrigger, getAction } = require('./automationRegistry');

const PRESETS = Object.freeze([
  { id: 'ORG_CAPACITY_THRESHOLD', name: 'Capacidad del evento', description: 'Avisar cuando un evento alcance un umbral de capacidad.', triggerType: 'CAPACITY_THRESHOLD_REACHED', triggerConfig: { percentage: 90 }, actionType: 'SEND_EMAIL', actionConfig: { title: 'Capacidad del evento', message: 'El evento alcanzó el umbral de capacidad.', recipients: [{ type: 'ORGANIZATION_ADMINS' }] }, requiredFeatures: [] },
  { id: 'ORG_CRITICAL_INCIDENT', name: 'Incidente crítico', description: 'Notificar a la organización cuando se cree un incidente crítico.', triggerType: 'incident.created', triggerConfig: {}, conditionTree: { type: 'group', operator: 'AND', children: [{ type: 'predicate', field: 'incident.severity', operator: 'EQ', value: 'CRITICAL' }] }, actionType: 'SEND_EMAIL', actionConfig: { title: 'Incidente crítico', message: 'Se creó un incidente crítico en un evento.', recipients: [{ type: 'ORGANIZATION_ADMINS' }] }, requiredFeatures: ['LIVE_OPERATIONS'] },
  { id: 'ORG_EVENT_STARTING', name: 'Evento próximo a comenzar', description: 'Avisar a los administradores antes del comienzo de cada evento.', triggerType: 'EVENT_STARTS_IN', triggerConfig: { hours_before: 24 }, actionType: 'SEND_EMAIL', actionConfig: { title: 'Evento próximo a comenzar', message: 'Un evento de la organización comenzará pronto.', recipients: [{ type: 'ORGANIZATION_ADMINS' }] }, requiredFeatures: [] },
  { id: 'ORG_STAFF_GPS_LOST', name: 'GPS de staff perdido', description: 'Notificar cuando un miembro del staff deje de reportar GPS.', triggerType: 'STAFF_GPS_LOST', triggerConfig: { minutes_without_signal: 10 }, actionType: 'SEND_EMAIL', actionConfig: { title: 'GPS de staff perdido', message: 'Un miembro del staff dejó de reportar una ubicación válida.', recipients: [{ type: 'ORGANIZATION_ADMINS' }] }, requiredFeatures: ['LIVE_OPERATIONS', 'GPS_TRACKING'] },
  { id: 'ORG_VEHICLE_OFFLINE', name: 'Vehículo sin señal', description: 'Notificar cuando un vehículo deje de reportar ubicación.', triggerType: 'vehicle.offline', triggerConfig: {}, actionType: 'SEND_EMAIL', actionConfig: { title: 'Vehículo sin señal', message: 'Un vehículo dejó de reportar ubicación.', recipients: [{ type: 'ORGANIZATION_ADMINS' }] }, requiredFeatures: ['LIVE_OPERATIONS', 'VEHICLE_TRACKING'] },
  { id: 'ORG_ROUTE_DEVIATION', name: 'Desvío de ruta', description: 'Notificar cuando se detecte un desvío de una ruta asignada.', triggerType: 'vehicle.route_deviation', triggerConfig: {}, actionType: 'SEND_EMAIL', actionConfig: { title: 'Desvío de ruta', message: 'Un vehículo reportó un desvío respecto de su ruta.', recipients: [{ type: 'ORGANIZATION_ADMINS' }] }, requiredFeatures: ['LIVE_OPERATIONS', 'VEHICLE_TRACKING'] },
]);

const listOrganizationAutomationPresets = async ({ hasFeature = async () => true } = {}) => {
  const available = [];
  for (const preset of PRESETS) {
    const trigger = getTrigger(preset.triggerType);
    const action = getAction(preset.actionType);
    if (!trigger || trigger.status !== 'ACTIVE' || !action || action.status !== 'ACTIVE' || !trigger.supportsOrganizationScope) continue;
    const featureAvailability = await Promise.all(preset.requiredFeatures.map((feature) => hasFeature(feature)));
    if (featureAvailability.some((enabled) => !enabled)) continue;
    available.push({ id: preset.id, name: preset.name, description: preset.description, triggerType: preset.triggerType, triggerConfig: { ...preset.triggerConfig }, conditionTree: preset.conditionTree || { type: 'group', operator: 'AND', children: [] }, actionType: preset.actionType, actionConfig: { ...preset.actionConfig }, scope: 'ORGANIZATION' });
  }
  return available;
};

const getOrganizationAutomationPreset = (id) => PRESETS.find((preset) => preset.id === id) || null;

module.exports = { PRESETS, listOrganizationAutomationPresets, getOrganizationAutomationPreset };
