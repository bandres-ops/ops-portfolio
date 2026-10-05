const OPERATIONAL_EVENTS = ['incident.updated', 'operational.event', 'alert.updated', 'route.updated'];

export function buildAttentionItems(incidents = [], alerts = [], limit = 4) {
  return [
    ...incidents.filter((incident) => ['OPEN', 'IN_PROGRESS'].includes(incident.status)).map((incident) => ({
      id: `incident:${incident.id}`, kind: 'incident', entityId: incident.id,
      title: incident.title || 'Incidente operativo', message: incident.description || incident.type,
      severity: incident.severity, occurredAt: incident.occurred_at,
    })),
    ...alerts.filter((alert) => alert.status === 'OPEN' && alert.sourceType !== 'incident').map((alert) => ({
      id: `alert:${alert.id}`, kind: 'alert', entityId: alert.id,
      title: alert.title || 'Alerta automática', message: alert.message,
      severity: alert.severity, occurredAt: alert.created_at || alert.createdAt,
    })),
  ].sort((a, b) => new Date(b.occurredAt || 0) - new Date(a.occurredAt || 0)).slice(0, limit);
}

export function notifyIncidentUpdate(payload, toast) {
  if (payload?.type !== 'created') return false;
  const message = payload.title ? `Incidente reportado: ${payload.title}` : 'Se reportó un nuevo incidente';
  if (payload.severity === 'CRITICAL') toast?.error(message, 6500);
  else toast?.info(message, 6500);
  return true;
}

export function subscribeToOperationsRealtime(socket, { eventId, onRefresh, onIncident, onRoute } = {}) {
  const handleEvent = (name) => (payload) => {
    if (!payload?.eventId || String(payload.eventId) !== String(eventId)) return;
    if (name === 'incident.updated') onIncident?.(payload);
    if (name === 'route.updated') onRoute?.(payload);
    if (name === 'operational.event' && payload.type === 'CHECKPOINT_REACHED') return;
    onRefresh?.(payload, name);
  };

  const listeners = OPERATIONAL_EVENTS.map((name) => [name, handleEvent(name)]);
  const handleConnect = () => onRefresh?.(null, 'connect');
  listeners.forEach(([name, listener]) => socket.on(name, listener));
  socket.on('connect', handleConnect);

  return () => {
    listeners.forEach(([name, listener]) => socket.off(name, listener));
    socket.off('connect', handleConnect);
  };
}
