export function isInvalidOperationalCheckpoint({ editor, lat, lng, radius }) {
  return (
    !editor.name?.trim() ||
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    !Number.isFinite(lng) ||
    lng < -180 ||
    lng > 180 ||
    !Number.isFinite(radius) ||
    radius <= 0
  );
}
