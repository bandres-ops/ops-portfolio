const { z } = require('zod');

const ENVIRONMENTS = ['development', 'staging', 'production'];
const DEFAULT_DEV_FRONTEND_URL = 'http://localhost:5173';
const DEFAULT_DEV_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
];
const LOOPBACK_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1']);

const normalizeOrigin = (value, { label = 'Origin', allowPath = false } = {}) => {
  if (typeof value !== 'string') {
    throw new Error(`${label} debe ser una URL valida`);
  }

  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} no puede estar vacio`);
  }

  if (trimmed === '*') {
    throw new Error(`${label} no puede ser wildcard (*)`);
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${label} debe ser una URL absoluta valida`);
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`${label} debe usar http o https`);
  }

  if (!allowPath && (parsed.pathname !== '/' || parsed.search || parsed.hash)) {
    throw new Error(`${label} debe ser un origen sin path, query ni hash`);
  }

  return parsed.origin;
};

const parseOriginList = (value, { label }) => {
  if (!value) return [];

  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => normalizeOrigin(entry, { label }));
};

const assertSafeOrigin = (origin, { label }) => {
  const parsed = new URL(origin);

  if (!isDevelopment) {
    if (parsed.protocol !== 'https:') {
      throw new Error(`${label} debe usar https en staging y production`);
    }

    if (LOOPBACK_HOSTNAMES.has(parsed.hostname)) {
      throw new Error(`${label} no puede apuntar a localhost en staging y production`);
    }
  }

  return origin;
};

const envSchema = z.object({
  NODE_ENV: z.enum(ENVIRONMENTS).default('development'),
  FRONTEND_URL: z.string().trim().optional(),
  CORS_ALLOWED_ORIGINS: z.string().trim().optional(),
  AUTH_COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  AUTH_COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).optional(),
});

const parsedEnv = envSchema.parse(process.env);
const isProduction = parsedEnv.NODE_ENV === 'production';
const isStaging = parsedEnv.NODE_ENV === 'staging';
const isDevelopment = parsedEnv.NODE_ENV === 'development';

const FRONTEND_URL = (() => {
  if (!parsedEnv.FRONTEND_URL) {
    if (isDevelopment) {
      return DEFAULT_DEV_FRONTEND_URL;
    }

    throw new Error('FRONTEND_URL es requerido en staging y production');
  }

  return assertSafeOrigin(normalizeOrigin(parsedEnv.FRONTEND_URL, { label: 'FRONTEND_URL' }), {
    label: 'FRONTEND_URL',
  });
})();

const extraAllowedOrigins = parseOriginList(parsedEnv.CORS_ALLOWED_ORIGINS, {
  label: 'CORS_ALLOWED_ORIGINS',
}).map((origin) => assertSafeOrigin(origin, { label: 'CORS_ALLOWED_ORIGINS' }));

const allowedOrigins = new Set([
  ...(isDevelopment ? DEFAULT_DEV_ALLOWED_ORIGINS : []),
  FRONTEND_URL,
  ...extraAllowedOrigins,
]);

const corsOptions = {
  origin(origin, callback) {
    if (!origin) {
      return callback(null, true);
    }

    let normalizedOrigin;
    try {
      normalizedOrigin = normalizeOrigin(origin, { label: 'Origin' });
    } catch (err) {
      return callback(err);
    }

    if (allowedOrigins.has(normalizedOrigin)) {
      return callback(null, true);
    }

    return callback(new Error(`CORS origin not allowed: ${origin}`));
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  credentials: true,
};

const secureCookie = (() => {
  if (!parsedEnv.AUTH_COOKIE_SECURE) {
    return !isDevelopment;
  }

  if (isDevelopment) {
    return parsedEnv.AUTH_COOKIE_SECURE === 'true';
  }

  if (parsedEnv.AUTH_COOKIE_SECURE !== 'true') {
    throw new Error('AUTH_COOKIE_SECURE debe ser true en staging y production');
  }

  return true;
})();

const sameSite = (() => {
  if (parsedEnv.AUTH_COOKIE_SAMESITE) {
    return parsedEnv.AUTH_COOKIE_SAMESITE;
  }

  return isDevelopment ? 'lax' : 'none';
})();

if (sameSite === 'none' && !secureCookie) {
  throw new Error('AUTH_COOKIE_SAMESITE=none requiere AUTH_COOKIE_SECURE=true');
}

const refreshCookieOptions = {
  httpOnly: true,
  secure: secureCookie,
  sameSite,
  path: '/api/auth',
};

module.exports = {
  APP_ENV: parsedEnv.NODE_ENV,
  FRONTEND_URL,
  ALLOWED_ORIGINS: Array.from(allowedOrigins),
  corsOptions,
  refreshCookieOptions,
  isDevelopment,
  isStaging,
  isProduction,
  normalizeOrigin,
};
