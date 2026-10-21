const FINAL_EVENT_STATUSES = new Set(['finished', 'completed']);

export const isEventEnded = (event, now = new Date()) => {
  const status = String(event?.status || '').toLowerCase();
  if (FINAL_EVENT_STATUSES.has(status)) return true;
  if (status !== 'active') return false;
  const endDate = event?.endDate ?? event?.end_date;
  if (!endDate) return false;
  const end = new Date(endDate);
  return !Number.isNaN(end.getTime()) && end.getTime() <= now.getTime();
};

export const getEventAdministrativeStatusLabel = (status) => {
  const labels = {
    draft: 'Estado administrativo: Borrador',
    active: 'Estado administrativo: Activo',
    finished: 'Estado administrativo: Finalizado',
    completed: 'Estado administrativo: Finalizado',
    cancelled: 'Estado administrativo: Cancelado',
    archived: 'Estado administrativo: Archivado',
  };
  return labels[String(status || '').toLowerCase()] || 'Estado administrativo: No disponible';
};

export const getEventRegistrationStatusLabel = (event, now = new Date()) => {
  if (!event) return null;
  if (String(event.status || '').toLowerCase() === 'active' && isEventEnded(event, now)) {
    return 'Inscripciones cerradas por fecha';
  }
  if (String(event.status || '').toLowerCase() === 'active') {
    return 'Inscripciones habilitadas por estado y fecha';
  }
  return 'Inscripciones no habilitadas por estado';
};

export const getEventTemporalStatusLabel = (event, now = new Date()) => {
  if (!event) return null;
  const startDate = event.startDate ?? event.start_date;
  if (!startDate) return null;
  const start = new Date(startDate);
  if (Number.isNaN(start.getTime())) return null;
  if (start.getTime() > now.getTime()) return 'Programado';
  const endDate = event.endDate ?? event.end_date;
  if (endDate) {
    const end = new Date(endDate);
    if (!Number.isNaN(end.getTime()) && end.getTime() <= now.getTime()) return 'Finalizado por fecha';
    if (!Number.isNaN(end.getTime()) && end.getTime() > now.getTime()) return 'En curso por fecha';
  }
  return 'Inicio transcurrido · fin sin confirmar';
};
