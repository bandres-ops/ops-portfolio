export const ONLINE_WINDOW_MS = 2 * 60 * 1000;
export const STALE_WINDOW_MS = 15 * 60 * 1000;
export const HISTORY_WINDOW_HOURS = 4;
export const DEFAULT_CENTER = [-34.6037, -58.3816];

export const getLocationStatus = (location, now = Date.now()) => {
  const lastSeen = location?.last_seen_at || location?.timestamp || location?.last_active;
  if (!lastSeen) return 'offline';
  const age = now - new Date(lastSeen).getTime();
  if (!Number.isFinite(age) || age < 0) return 'stale';
  if (age <= ONLINE_WINDOW_MS) return 'active';
  if (age <= STALE_WINDOW_MS) return 'stale';
  return 'offline';
};

export const LOCATION_STATUS_LABELS = Object.freeze({
  active: 'Ubicación reciente',
  stale: 'Ubicación desactualizada',
  offline: 'Sin señal',
});

export const normalizeLocation = (item) => {
  const latitude = item.latitude == null ? null : Number(item.latitude);
  const longitude = item.longitude == null ? null : Number(item.longitude);
  const lastSeen = item.last_seen_at || item.timestamp || item.last_active || null;
  const onlineFromServer = typeof item.is_online === 'boolean' ? item.is_online : null;

  return {
    id: item.id || item.staff_id,
    staff_id: item.staff_id,
    full_name: item.full_name,
    email: item.email,
    role: item.role,
    address_label: item.address_label || null,
    staff_status: item.staff_status || 'active',
    latitude,
    longitude,
    accuracy: item.accuracy == null ? null : Number(item.accuracy),
    timestamp: item.timestamp || null,
    last_seen_at: lastSeen,
    is_online: onlineFromServer ?? Boolean(lastSeen && Date.now() - new Date(lastSeen).getTime() <= ONLINE_WINDOW_MS),
  };
};

import { formatDistanceToNowStrict } from 'date-fns';
import { es } from 'date-fns/locale';

export const formatTime = (value) => {
  if (!value) return 'Sin posición';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin posición';

  return `Hace ${formatDistanceToNowStrict(date, { locale: es })}`;
};

export const formatCoords = (location) => {
  if (location.latitude == null || location.longitude == null) return 'Sin coordenadas';
  return `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;
};

export const formatReverseGeocodeResult = (place) => {
  if (!place) return '';
  const address = place.address || {};
  const street = [address.road || address.pedestrian || address.footway, address.house_number].filter(Boolean).join(' ');
  const locality = address.suburb || address.neighbourhood || address.city_district || address.city || address.town || address.village;
  const region = address.city || address.town || address.state;
  const parts = [...new Set([street, locality, region].filter(Boolean))];
  return parts.slice(0, 3).join(', ') || String(place.display_name || '').split(',').slice(0, 3).join(', ').trim();
};

export const parseTimestamp = (value) => {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
};

export const buildLatestLocations = (items) => {
  const latest = new Map();

  items.forEach((item) => {
    const current = normalizeLocation(item);
    const existing = latest.get(current.staff_id);
    if (!existing || parseTimestamp(current.timestamp || current.last_seen_at) > parseTimestamp(existing.timestamp || existing.last_seen_at)) {
      latest.set(current.staff_id, current);
    }
  });

  return Array.from(latest.values());
};

export const groupHistoryByStaff = (items) => {
  const grouped = new Map();

  items.forEach((item) => {
    const current = normalizeLocation(item);
    if (!grouped.has(current.staff_id)) grouped.set(current.staff_id, []);
    grouped.get(current.staff_id).push(current);
  });

  return Array.from(grouped.entries()).map(([staffId, points]) => {
    const ordered = [...points].sort((a, b) => parseTimestamp(a.timestamp) - parseTimestamp(b.timestamp));
    return { staffId, points: ordered, latest: ordered[ordered.length - 1] };
  });
};

export const escapeHtml = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

export const buildPopupHtml = (location) => {
  const positionText = location.latitude == null || location.longitude == null
    ? 'Sin posición todavía'
    : location.address_label || 'Buscando dirección…';

  return `
    <div style="min-width: 180px">
      <div style="font-weight: 700; margin-bottom: 4px;">${escapeHtml(location.full_name)}</div>
      <div style="font-size: 12px; color: #475569; margin-bottom: 6px;">${escapeHtml(location.role || 'staff')}</div>
      <div style="font-size: 12px; color: #0f172a; margin-bottom: 2px;">${positionText}</div>
      <div style="font-size: 12px; color: #475569;">Actualizado ${formatTime(location.last_seen_at)}</div>
    </div>
  `;
};

export const buildCheckpointPopupHtml = (checkpoint) => {
  const attendance = checkpoint.attendanceSummary;
  return `
    <div style="min-width: 150px; text-align: center;">
      <div style="font-weight: 700; color: #b45309; margin-bottom: 4px;">${escapeHtml(checkpoint.name)}</div>
      <div style="font-size: 12px; color: #475569;">Radio: ${checkpoint.radius}m</div>
      ${attendance ? `<div style="font-size: 12px; color: #0f766e; margin-top: 5px;">Asistencia: ${attendance.present}/${attendance.expected} · ${attendance.pending} pendientes</div>` : '<div style="font-size: 12px; color: #64748b; margin-top: 5px;">Sin control de asistencia</div>'}
    </div>
  `;
};

export const buildViewLocations = (locations, now) => locations
  .map((location) => {
    const locationStatus = getLocationStatus(location, now);
    return {
      ...location,
      location_status: locationStatus,
      location_status_label: LOCATION_STATUS_LABELS[locationStatus],
      is_online: locationStatus === 'active',
    };
  })
  .sort((a, b) => {
    if (a.is_online !== b.is_online) return a.is_online ? -1 : 1;
    return (a.full_name || '').localeCompare(b.full_name || '', 'es');
  });

export const getLatestLocationTimestamp = (locations) => locations.reduce((latest, location) => {
  const candidate = location.last_seen_at || location.timestamp;
  if (!candidate) return latest;
  if (!latest) return candidate;
  return new Date(candidate).getTime() > new Date(latest).getTime() ? candidate : latest;
}, null);

export const getStaffInsideCheckpoint = (locations, checkpoint) => {
  const earthRadiusMeters = 6371e3;
  const degreesToRadians = Math.PI / 180;

  return locations.filter((location) => {
    if (!location.latitude || !location.longitude) return false;
    const latitudeDelta = (location.latitude - checkpoint.lat) * degreesToRadians;
    const longitudeDelta = (location.longitude - checkpoint.lng) * degreesToRadians;
    const haversine = Math.sin(latitudeDelta / 2) ** 2
      + Math.cos(checkpoint.lat * degreesToRadians)
      * Math.cos(location.latitude * degreesToRadians)
      * Math.sin(longitudeDelta / 2) ** 2;
    const angularDistance = 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
    return earthRadiusMeters * angularDistance <= (checkpoint.radius || 50);
  });
};
