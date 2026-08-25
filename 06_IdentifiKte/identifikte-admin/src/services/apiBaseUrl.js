const isDevelopmentBuild = import.meta.env.DEV === true;
const configuredApiUrl = String(import.meta.env.VITE_API_URL || '').trim();
const fallbackApiUrl = isDevelopmentBuild ? 'http://localhost:3000' : 'https://api.identifikte.com';
const apiUrl = configuredApiUrl || fallbackApiUrl;

let parsedApiUrl;
try {
  parsedApiUrl = new URL(apiUrl);
} catch {
  throw new Error('VITE_API_URL debe ser una URL absoluta válida');
}

if (!['http:', 'https:'].includes(parsedApiUrl.protocol)) {
  throw new Error('VITE_API_URL debe utilizar HTTP o HTTPS');
}

if (!isDevelopmentBuild && parsedApiUrl.protocol !== 'https:') {
  throw new Error('La API de producción debe utilizar HTTPS');
}

if (parsedApiUrl.username || parsedApiUrl.password) {
  throw new Error('VITE_API_URL no puede contener credenciales');
}

export const API_BASE_URL = apiUrl.replace(/\/$/, '');
export const IS_DEVELOPMENT_BUILD = isDevelopmentBuild;
