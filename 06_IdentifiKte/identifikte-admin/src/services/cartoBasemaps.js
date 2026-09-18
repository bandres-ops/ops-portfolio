const CARTO_RASTER_BASE_URL = 'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png';
const configuredKey = String(import.meta.env.VITE_CARTO_BASEMAPS_API_KEY || '').trim();

// CARTO requires this key in the public tile request. It is intentionally read
// from build configuration rather than stored in source control.
export const CARTO_VOYAGER_TILE_URL = configuredKey
  ? `${CARTO_RASTER_BASE_URL}?key=${encodeURIComponent(configuredKey)}`
  : CARTO_RASTER_BASE_URL;

export const CARTO_ATTRIBUTION = '&copy; OpenStreetMap contributors &copy; CARTO';
