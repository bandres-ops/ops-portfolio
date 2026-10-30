const { isIP } = require('node:net');

// API domains declared in release workflows, runtime defaults and env examples.
const PRODUCTION_API_HOSTS = Object.freeze([
  'api.identifikte.app', 'api.identifikte.com', 'identifikte-events-api.onrender.com',
]);
const fail = (message) => { throw new Error(`[API config] ${message}`); };
function validateBuildApiConfig(mode, env, { requireProductionHttps = false } = {}) {
  const staging = mode === 'staging' || env.VITE_APP_ENV === 'staging';
  const value = String(env.VITE_API_URL || '').trim();
  if (staging && (env.VITE_APP_ENV !== 'staging' || !value)) {
    fail('El build staging requiere VITE_APP_ENV=staging y VITE_API_URL explícita.');
  }
  if (!staging && (mode !== 'production' || !requireProductionHttps || !value)) return;
  let url;
  try { url = new URL(value); } catch { fail('VITE_API_URL debe ser una URL absoluta válida.'); }
  if (staging && !/^https:\/\/[^/\\]/i.test(value)) fail('VITE_API_URL debe ser una URL absoluta válida con HTTPS.');
  if (url.protocol !== 'https:') fail('VITE_API_URL debe utilizar HTTPS.');
  if (url.username || url.password) fail('VITE_API_URL no puede contener credenciales.');
  if (!staging) return;
  if (/[\\\s]/.test(String(env.VITE_API_URL)) || value.includes('?') || value.includes('#')) fail('VITE_API_URL debe ser una URL base válida, sin espacios, query ni fragmento.');
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (PRODUCTION_API_HOSTS.some((production) => host === production || host.endsWith(`.${production}`))) {
    fail('El build staging no puede apuntar a la API de producción ni a sus alias declarados.');
  }
  // Reject local addresses structurally, including alternative numeric IPv4 forms
  // normalized by URL (127.1, 2130706433, 0x7f000001) and bracketed IPv6.
  if (isIP(host.replace(/^\[|\]$/g, '')) || !host.includes('.')
    || /(^|\.)(localhost|local|internal)$/.test(host)
    || !host.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
    fail('La API de staging debe usar HTTPS y un dominio remoto válido, sin direcciones locales o IP literales.');
  }
}
module.exports = { PRODUCTION_API_HOSTS, validateBuildApiConfig };
