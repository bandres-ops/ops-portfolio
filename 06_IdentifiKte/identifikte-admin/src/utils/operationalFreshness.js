export const formatOperationalAge = (value, now = Date.now()) => {
  if (!value) return 'Sin registro';
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return 'Fecha no disponible';
  const ageMs = now - timestamp;
  if (ageMs < -60_000) return 'Hora no confiable';
  if (ageMs < 60_000) return 'Hace menos de 1 min';

  const minutes = Math.floor(ageMs / 60_000);
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return `Hace ${days} ${days === 1 ? 'día' : 'días'}`;
};

export const formatOperationalTimestamp = (value) => {
  if (!value || !Number.isFinite(new Date(value).getTime())) return 'Fecha no disponible';
  return new Date(value).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' });
};

export const isOperationalDataStale = (value, now = Date.now(), staleAfterMs = 15 * 60_000) => {
  if (!value) return true;
  const timestamp = new Date(value).getTime();
  const ageMs = now - timestamp;
  return !Number.isFinite(timestamp) || ageMs < -60_000 || ageMs > staleAfterMs;
};
