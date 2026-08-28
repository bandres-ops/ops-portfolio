const axios = require('axios');
const { AppError } = require('../middleware/errorHandler');

const DEFAULT_PROFILE = 'driving';
const MAX_WAYPOINTS = 100;
const DEFAULT_TIMEOUT_MS = 10_000;

const routingConfig = () => ({
  provider: String(process.env.ROUTING_PROVIDER || 'osrm').trim().toLowerCase(),
  baseUrl: String(process.env.ROUTING_PROVIDER_URL || '').trim().replace(/\/$/, ''),
  profile: String(process.env.ROUTING_PROFILE || DEFAULT_PROFILE).trim().toLowerCase(),
  timeoutMs: Math.max(1_000, Number(process.env.ROUTING_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS),
});

const normalizePoint = (point) => {
  const longitude = Number(point?.longitude ?? point?.lng ?? point?.[0]);
  const latitude = Number(point?.latitude ?? point?.lat ?? point?.[1]);
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) {
    throw new AppError('La ruta contiene coordenadas inválidas.', 400, 'INVALID_ROUTE_COORDINATES');
  }
  return { longitude, latitude };
};

const normalizePoints = (points) => {
  if (!Array.isArray(points) || points.length < 2 || points.length > MAX_WAYPOINTS) {
    throw new AppError(`Una ruta necesita entre 2 y ${MAX_WAYPOINTS} puntos válidos.`, 400, 'INVALID_ROUTE_POINTS');
  }
  return points.map(normalizePoint);
};

const normalizeProviderGeometry = (geometry) => {
  const coordinates = geometry?.type === 'LineString' ? geometry.coordinates : null;
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    throw new AppError('El proveedor no devolvió una geometría vial válida.', 502, 'ROUTING_INVALID_RESPONSE');
  }
  return {
    type: 'LineString',
    coordinates: coordinates.map((point) => {
      if (!Array.isArray(point) || point.length < 2) throw new AppError('El proveedor devolvió coordenadas inválidas.', 502, 'ROUTING_INVALID_RESPONSE');
      const [longitude, latitude] = [Number(point[0]), Number(point[1])];
      if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) {
        throw new AppError('El proveedor devolvió coordenadas inválidas.', 502, 'ROUTING_INVALID_RESPONSE');
      }
      return [longitude, latitude];
    }),
  };
};

const normalizeOsrmResponse = (payload, provider) => {
  if (payload?.code !== 'Ok' || !payload.routes?.[0]) {
    if (payload?.code === 'NoRoute') throw new AppError('No encontramos un recorrido vial válido entre estos puntos.', 422, 'ROUTE_NOT_FOUND');
    throw new AppError('El proveedor de rutas no devolvió un recorrido válido.', 502, 'ROUTING_INVALID_RESPONSE');
  }
  const route = payload.routes[0];
  return {
    geometry: normalizeProviderGeometry(route.geometry),
    distanceMeters: Number.isFinite(Number(route.distance)) ? Number(route.distance) : null,
    durationSeconds: Number.isFinite(Number(route.duration)) ? Number(route.duration) : null,
    provider,
    status: 'CALCULATED',
  };
};

const calculateRoute = async ({ points, profile } = {}) => {
  const config = routingConfig();
  const normalizedPoints = normalizePoints(points);
  if (!config.baseUrl) throw new AppError('El cálculo de rutas no está configurado en el servidor.', 503, 'ROUTING_NOT_CONFIGURED');
  if (config.provider !== 'osrm') throw new AppError('El proveedor de rutas configurado no es compatible.', 503, 'ROUTING_PROVIDER_UNSUPPORTED');

  const selectedProfile = String(profile || config.profile || DEFAULT_PROFILE).trim().toLowerCase();
  const coordinates = normalizedPoints.map(({ longitude, latitude }) => `${longitude},${latitude}`).join(';');
  const url = `${config.baseUrl}/route/v1/${encodeURIComponent(selectedProfile)}/${coordinates}`;
  try {
    const response = await axios.get(url, {
      params: { overview: 'full', geometries: 'geojson', steps: 'false' },
      timeout: config.timeoutMs,
      validateStatus: () => true,
    });
    if (response.status === 429) throw new AppError('El proveedor de rutas alcanzó su límite temporal.', 503, 'ROUTING_RATE_LIMITED');
    if (response.status < 200 || response.status >= 300) throw new AppError('El proveedor de rutas no está disponible.', 503, 'ROUTING_PROVIDER_UNAVAILABLE');
    return normalizeOsrmResponse(response.data, config.provider);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') throw new AppError('El cálculo de la ruta tardó demasiado. Intentá nuevamente.', 504, 'ROUTING_TIMEOUT');
    throw new AppError('No se pudo calcular la ruta sobre la red vial. Intentá nuevamente.', 503, 'ROUTING_PROVIDER_UNAVAILABLE');
  }
};

module.exports = { calculateRoute, normalizePoint, normalizePoints, normalizeProviderGeometry, normalizeOsrmResponse, routingConfig };
