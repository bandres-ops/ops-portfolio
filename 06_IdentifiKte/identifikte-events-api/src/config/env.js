require('dotenv').config();

const { z } = require('zod');
const { assertDistinctJwtSecrets } = require('./jwtSecrets');

const ENVIRONMENTS = ['development', 'test', 'staging', 'production'];
const DEFAULT_DEV_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5174',
  'http://localhost:5175',
  'http://127.0.0.1:5175',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:8081',
  'http://127.0.0.1:8081',
];
// Capacitor Android serves the bundled app from a loopback origin. These are
// fixed native-app origins, not user-configurable browser origins.
const NATIVE_ANDROID_ALLOWED_ORIGINS = [
  'http://localhost',
  'https://localhost',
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

const requiredText = (label) =>
  z.preprocess(
    (value) => (typeof value === 'string' ? value : ''),
    z.string().trim().min(1, `${label} es requerido`)
  );

const strongSecret = (label) => requiredText(label).refine((value) => {
  const environment = process.env.NODE_ENV === 'production'
    ? 'production'
    : (process.env.APP_ENV || process.env.NODE_ENV || 'development');
  if (environment === 'development' || environment === 'test') return true;
  const normalized = value.toLowerCase();
  return value.length >= 32
    && !['secret', 'changeme', 'change-me', 'password', 'jwt-secret', 'test-secret'].some((placeholder) => normalized.includes(placeholder));
}, `${label} debe tener al menos 32 caracteres y no puede ser un valor predecible en staging/production`);

const is32ByteKey = (value) => {
  const normalized = String(value || '').trim();
  if (/^[0-9a-f]{64}$/i.test(normalized)) return true;
  if (!/^[A-Za-z0-9+/]{43}=$|^[A-Za-z0-9+/]{42}==$/.test(normalized)) return false;
  return Buffer.from(normalized, 'base64').length === 32;
};

const encryptionKey = (label) => z.string().trim().refine(is32ByteKey, `${label} debe contener exactamente 32 bytes en hex o base64`).optional();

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

  if (!isDevelopmentLike) {
    if (parsed.protocol !== 'https:') {
      throw new Error(`${label} debe usar https en staging y production`);
    }

    if (LOOPBACK_HOSTNAMES.has(parsed.hostname)) {
      throw new Error(`${label} no puede apuntar a localhost en staging y production`);
    }
  }

  return origin;
};

const portSchema = z.preprocess(
  (value) => (typeof value === 'string' ? value : ''),
  z
    .string()
    .trim()
    .min(1, 'PORT es requerido')
    .regex(/^\d+$/, 'PORT debe ser un numero entero')
    .transform((value) => Number(value))
    .refine((value) => value >= 1 && value <= 65535, 'PORT debe estar entre 1 y 65535')
);

const envSchema = z.object({
  NODE_ENV: z.enum(ENVIRONMENTS).default('development'),
  APP_ENV: z.enum(ENVIRONMENTS).optional(),
  PORT: portSchema,
  DATABASE_URL: requiredText('DATABASE_URL'),
  JWT_SECRET: strongSecret('JWT_SECRET'),
  JWT_REFRESH_SECRET: strongSecret('JWT_REFRESH_SECRET'),
  FRONTEND_URL: requiredText('FRONTEND_URL'),
  ADMIN_FRONTEND_URL: z.string().trim().optional(),
  PAYMENTS_ENABLED: z.enum(['true', 'false']).default('false'),
  MERCADOPAGO_ACCESS_TOKEN: z.string().trim().optional(),
  MERCADOPAGO_WEBHOOK_URL: z.string().trim().optional(),
  // P0 SECURITY FIX: required in production/staging — optional only for development/test
  MERCADOPAGO_WEBHOOK_SECRET: z.preprocess(
    (value) => (typeof value === 'string' ? value.trim() : undefined),
    z.string().min(16, 'MERCADOPAGO_WEBHOOK_SECRET debe tener al menos 16 caracteres').optional()
  ),
  MERCADOPAGO_CLIENT_ID: z.string().trim().optional(),
  MERCADOPAGO_CLIENT_SECRET: z.string().trim().optional(),
  // Optional: validated for strength when provided. When absent, env.js derives a
  // deterministic secret from JWT_SECRET (see below), so existing deploys keep working.
  MAGIC_LINK_SECRET: z.preprocess(
    (value) => (typeof value === 'string' ? value.trim() : undefined),
    z.string().min(16, 'MAGIC_LINK_SECRET debe tener al menos 16 caracteres').optional()
  ),
  SMTP_HOST: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().min(1).optional()
  ),
  SMTP_PORT: z.preprocess(
    (value) => {
      if (typeof value !== 'string') return undefined;
      const trimmed = value.trim();
      if (!trimmed) return undefined;
      return Number(trimmed);
    },
    z.number().int().min(1).max(65535).optional()
  ),
  SMTP_USER: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().min(1).optional()
  ),
  SMTP_PASS: z.preprocess(
    (value) => (typeof value === 'string' && value.length > 0 ? value : undefined),
    z.string().min(1).optional()
  ),
  SMTP_FROM: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().min(1).optional()
  ),
  EMAIL_REPLY_TO: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().email().optional()
  ),
  MARKETING_LEAD_RECIPIENT: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined),
    z.string().email().optional()
  ),
  CORS_ALLOWED_ORIGINS: z.string().trim().optional(),
  USE_REDIS: z.enum(['true', 'false']).default('true'),
  REDIS_URL: z.string().trim().optional(),
  EMAIL_ENABLED: z.enum(['true', 'false']).default('false'),
  STAGING_ALLOW_REAL_EMAILS: z.enum(['true', 'false']).default('false'),
  STAGING_EMAIL_ALLOWLIST: z.string().trim().optional(),
  AUTH_COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  AUTH_COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).optional(),
  PUBLIC_API_URL: z.string().trim().optional(),
  MERCADOPAGO_CURRENCY_ID: z.string().trim().optional(),
  LOG_LEVEL: z.string().trim().optional(),
  SUPERADMIN_EMAIL: z.string().trim().optional(),
  SUPERADMIN_PASSWORD: z.string().optional(),
  RESEND_API_KEY: z.string().trim().optional(),
  STORAGE_PROVIDER: z.enum(['local', 's3', 'r2', 'gcs', 'minio']).optional(),
  STORAGE_BUCKET: z.string().trim().optional(),
  STORAGE_ENDPOINT: z.string().trim().optional(),
  STORAGE_REGION: z.string().trim().optional(),
  STORAGE_ACCESS_KEY: z.string().trim().optional(),
  STORAGE_SECRET_KEY: z.string().trim().optional(),
  TRUST_PROXY_HOPS: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? Number(value) : undefined),
    z.number().int().min(1).optional()
  ),
  MFA_ENCRYPTION_KEY: z.string().trim().min(32).optional(),
  MFA_ENCRYPTION_KEY_VERSION: z.string().trim().regex(/^[A-Za-z0-9._-]{1,32}$/).default('v1'),
  MFA_ENCRYPTION_PREVIOUS_KEYS: z.string().trim().optional(),
  MFA_ENCRYPTION_LEGACY_KEY: z.string().min(32).optional(),
  PERSISTED_CREDENTIALS_ENCRYPTION_KEY: encryptionKey('PERSISTED_CREDENTIALS_ENCRYPTION_KEY'),
  PERSISTED_CREDENTIALS_KEY_VERSION: z.string().trim().regex(/^[A-Za-z0-9._-]{1,32}$/).default('v1'),
  PERSISTED_CREDENTIALS_PREVIOUS_KEYS: z.string().trim().optional(),
  PERSISTED_CREDENTIALS_LEGACY_JWT_SECRET: z.string().min(1).optional(),
  CONNECTOR_CREDENTIALS_ENCRYPTION_KEY: z.string().trim().min(32).optional(),
  CONNECTOR_CREDENTIALS_KEY_VERSION: z.string().trim().max(32).default('v1'),
  OAUTH_CONNECTOR_CALLBACK_URL: z.string().url().refine((value) => /^https:\/\//i.test(value), 'OAuth connector callback must use HTTPS').optional(),
  RETENTION_ENABLED: z.enum(['true', 'false']).default('false'),
  RETENTION_DRY_RUN: z.enum(['true', 'false']).default('true'),
  RETENTION_BATCH_SIZE: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? Number(value) : 100),
    z.number().int().min(1).max(1000)
  ),
  RETENTION_GPS_DAYS: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? Number(value) : 7),
    z.number().int().min(1)
  ),
  RETENTION_SCANS_DAYS: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? Number(value) : 730),
    z.number().int().min(730)
  ),
  RETENTION_PRIVATE_FILES_DAYS: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? Number(value) : 90),
    z.number().int().min(1)
  ),
  RETENTION_REGISTRATION_PII_DAYS: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? Number(value) : 180),
    z.number().int().min(1)
  ),
  RETENTION_EXPORTS_HOURS: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? Number(value) : 24),
    z.number().int().min(1)
  ),
  RETENTION_AUDIT_DAYS: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() ? Number(value) : 365),
    z.number().int().min(365)
  ),
});

const parsedEnvResult = envSchema.safeParse(process.env);

if (!parsedEnvResult.success) {
  const mercadoPagoIssues = parsedEnvResult.error.issues
    .filter((issue) =>
      ['MERCADOPAGO_ACCESS_TOKEN', 'MERCADOPAGO_WEBHOOK_URL'].includes(issue.path.join('.'))
    )
    .map((issue) => issue.path.join('.'));

  if (mercadoPagoIssues.length > 0) {
    console.error(
      `Configuracion de Mercado Pago incompleta: faltan o son invalidas ${[
        ...new Set(mercadoPagoIssues),
      ].join(', ')}.`
    );
  }

  const lines = parsedEnvResult.error.issues.map((issue) => {
    const field = issue.path.length > 0 ? issue.path.join('.') : 'ENV';
    return `- ${field}: ${issue.message}`;
  });

  console.error('Error de validacion de variables de entorno:');
  for (const line of lines) {
    console.error(line);
  }
  process.exit(1);
}

const parsedEnv = parsedEnvResult.data;
const APP_ENV = parsedEnv.NODE_ENV === 'production' ? 'production' : (parsedEnv.APP_ENV || parsedEnv.NODE_ENV);
const isProduction = APP_ENV === 'production';
const isStaging = APP_ENV === 'staging';
const isDevelopment = APP_ENV === 'development';
const isTest = APP_ENV === 'test';
const isDevelopmentLike = isDevelopment || isTest;
if (!isDevelopmentLike && (!parsedEnv.STORAGE_PROVIDER || parsedEnv.STORAGE_PROVIDER === 'local')) {
  console.error('[SECURITY] En staging/production STORAGE_PROVIDER debe configurarse explícitamente con almacenamiento persistente.');
  process.exit(1);
}
const validateMercadoPagoEnabled = () => {
  if (!parsedEnv.PAYMENTS_ENABLED || parsedEnv.PAYMENTS_ENABLED === 'false') return;
  if (!parsedEnv.MERCADOPAGO_ACCESS_TOKEN) throw new Error('PAYMENTS_ENABLED=true requiere MERCADOPAGO_ACCESS_TOKEN.');
  let webhook;
  try { webhook = new URL(parsedEnv.MERCADOPAGO_WEBHOOK_URL || ''); } catch { webhook = null; }
  if (!webhook || !['http:', 'https:'].includes(webhook.protocol)) throw new Error('PAYMENTS_ENABLED=true requiere MERCADOPAGO_WEBHOOK_URL válida.');
  if (webhook.username || webhook.password) throw new Error('MERCADOPAGO_WEBHOOK_URL no debe contener credenciales.');
  if (!isDevelopmentLike && (webhook.protocol !== 'https:' || LOOPBACK_HOSTNAMES.has(webhook.hostname))) {
    throw new Error('MERCADOPAGO_WEBHOOK_URL debe usar HTTPS y no puede apuntar a loopback en staging/production.');
  }
  if (!isDevelopmentLike && !parsedEnv.MERCADOPAGO_WEBHOOK_SECRET) throw new Error('PAYMENTS_ENABLED=true requiere MERCADOPAGO_WEBHOOK_SECRET en staging/production.');
};
try { validateMercadoPagoEnabled(); } catch (error) { console.error(error.message); process.exit(1); }

if (!isDevelopmentLike) {
  try {
    assertDistinctJwtSecrets({ accessSecret: parsedEnv.JWT_SECRET, refreshSecret: parsedEnv.JWT_REFRESH_SECRET });
  } catch (error) {
    console.error(`[SECURITY] ${error.message}.`);
    process.exit(1);
  }
}

const isRedisEnabled = parsedEnv.USE_REDIS === 'true';

if (isStaging) {
  if (isRedisEnabled && !parsedEnv.REDIS_URL) {
    console.error('[STAGING] REDIS_URL es obligatorio cuando USE_REDIS=true.');
    process.exit(1);
  }
  if (!parsedEnv.CORS_ALLOWED_ORIGINS) {
    console.error('[STAGING] CORS_ALLOWED_ORIGINS debe declarar explícitamente los orígenes de staging.');
    process.exit(1);
  }
  if (/^(APP_USR-|APP_USR|LIVE)/i.test(parsedEnv.MERCADOPAGO_ACCESS_TOKEN)) {
    console.error('[STAGING] MERCADOPAGO_ACCESS_TOKEN parece productivo; usa credenciales TEST/sandbox.');
    process.exit(1);
  }
  if (parsedEnv.EMAIL_ENABLED === 'true' && !parsedEnv.RESEND_API_KEY && !parsedEnv.SMTP_HOST) {
    console.error('[STAGING] EMAIL_ENABLED=true requiere provider de email sandbox configurado.');
    process.exit(1);
  }
  if (parsedEnv.STAGING_ALLOW_REAL_EMAILS === 'true' && !parsedEnv.STAGING_EMAIL_ALLOWLIST) {
    console.error('[STAGING] STAGING_ALLOW_REAL_EMAILS=true requiere STAGING_EMAIL_ALLOWLIST explícita.');
    process.exit(1);
  }
}

// When payments are enabled, webhook verification is mandatory in staging and
// production to prevent forged payment confirmations.
if (parsedEnv.PAYMENTS_ENABLED === 'true' && !isDevelopmentLike && !parsedEnv.MERCADOPAGO_WEBHOOK_SECRET) {
  console.error(
    '[SECURITY] MERCADOPAGO_WEBHOOK_SECRET es obligatorio en production/staging.\n' +
    'Sin este valor, cualquier atacante puede confirmar pagos falsos enviando\n' +
    'POST al endpoint del webhook. El servidor no puede iniciar de forma segura.\n' +
    'Genera un secreto con: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'
  );
  process.exit(1);
}

if (!isDevelopmentLike && !parsedEnv.CONNECTOR_CREDENTIALS_ENCRYPTION_KEY) {
  console.error('[SECURITY] CONNECTOR_CREDENTIALS_ENCRYPTION_KEY es obligatorio en production/staging para almacenar credenciales de terceros de forma segura.');
  process.exit(1);
}

if (!isDevelopmentLike && !parsedEnv.PERSISTED_CREDENTIALS_ENCRYPTION_KEY) {
  console.error('[SECURITY] PERSISTED_CREDENTIALS_ENCRYPTION_KEY es obligatoria en production/staging; no se deriva de JWT_SECRET.');
  process.exit(1);
}

const FRONTEND_URL = assertSafeOrigin(
  normalizeOrigin(parsedEnv.FRONTEND_URL, { label: 'FRONTEND_URL' }),
  { label: 'FRONTEND_URL' }
);

const ADMIN_FRONTEND_URL = parsedEnv.ADMIN_FRONTEND_URL
  ? assertSafeOrigin(normalizeOrigin(parsedEnv.ADMIN_FRONTEND_URL, { label: 'ADMIN_FRONTEND_URL' }), { label: 'ADMIN_FRONTEND_URL' })
  : FRONTEND_URL;

const extraAllowedOrigins = parseOriginList(parsedEnv.CORS_ALLOWED_ORIGINS, {
  label: 'CORS_ALLOWED_ORIGINS',
}).map((origin) => assertSafeOrigin(origin, { label: 'CORS_ALLOWED_ORIGINS' }));

const allowedOrigins = new Set([
  ...(isDevelopmentLike ? DEFAULT_DEV_ALLOWED_ORIGINS : []),
  ...NATIVE_ANDROID_ALLOWED_ORIGINS,
  FRONTEND_URL,
  ...extraAllowedOrigins,
]);

const marketingAllowedOrigins = new Set([
  'https://identifikte.app',
  'https://www.identifikte.app',
  ...(isDevelopmentLike ? ['http://localhost:4321', 'http://127.0.0.1:4321'] : []),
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

    // Log the rejection for debugging instead of throwing a generic Error
    // that the errorHandler converts into a confusing 500.
    console.warn(
      `[CORS] Rejected origin: ${origin} | Allowed: ${Array.from(allowedOrigins).join(', ')}`
    );
    return callback(null, false);
  },

  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  credentials: true,
  exposedHeaders: ['Content-Disposition','X-Card-Print-Document-Id','X-Card-Print-Document-Sequence','X-Card-Print-Document-SHA256'],
};

const secureCookie = (() => {
  if (isDevelopmentLike) {
    return parsedEnv.AUTH_COOKIE_SECURE === 'true';
  }

  // Force secure cookies on staging and production
  return true;
})();

const sameSite = (() => {
  if (parsedEnv.AUTH_COOKIE_SAMESITE) {
    return parsedEnv.AUTH_COOKIE_SAMESITE;
  }

  return isDevelopmentLike ? 'lax' : 'none';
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
  APP_ENV,
  PORT: parsedEnv.PORT,
  DATABASE_URL: parsedEnv.DATABASE_URL,
  JWT_SECRET: parsedEnv.JWT_SECRET,
  JWT_REFRESH_SECRET: parsedEnv.JWT_REFRESH_SECRET,
  FRONTEND_URL,
  ADMIN_FRONTEND_URL,
  MERCADOPAGO_ACCESS_TOKEN: parsedEnv.MERCADOPAGO_ACCESS_TOKEN,
  PAYMENTS_ENABLED: parsedEnv.PAYMENTS_ENABLED === 'true',
  USE_REDIS: isRedisEnabled,
  REDIS_URL: parsedEnv.REDIS_URL || null,
  EMAIL_ENABLED: parsedEnv.EMAIL_ENABLED === 'true',
  STAGING_ALLOW_REAL_EMAILS: parsedEnv.STAGING_ALLOW_REAL_EMAILS === 'true',
  STAGING_EMAIL_ALLOWLIST: parsedEnv.STAGING_EMAIL_ALLOWLIST || null,
  SMTP_HOST: parsedEnv.SMTP_HOST || null,
  SMTP_PORT: parsedEnv.SMTP_PORT || null,
  SMTP_USER: parsedEnv.SMTP_USER || null,
  SMTP_PASS: parsedEnv.SMTP_PASS || null,
  SMTP_FROM: parsedEnv.SMTP_FROM || null,
  EMAIL_REPLY_TO: parsedEnv.EMAIL_REPLY_TO || 'soporte@identifikte.app',
  MARKETING_LEAD_RECIPIENT: parsedEnv.MARKETING_LEAD_RECIPIENT || parsedEnv.EMAIL_REPLY_TO || 'soporte@identifikte.app',
  MERCADOPAGO_WEBHOOK_URL: parsedEnv.MERCADOPAGO_WEBHOOK_URL?.trim() || null,
  MERCADOPAGO_WEBHOOK_SECRET: parsedEnv.MERCADOPAGO_WEBHOOK_SECRET || null,
  MERCADOPAGO_CLIENT_ID: parsedEnv.MERCADOPAGO_CLIENT_ID || null,
  MERCADOPAGO_CLIENT_SECRET: parsedEnv.MERCADOPAGO_CLIENT_SECRET || null,
  MAGIC_LINK_SECRET: parsedEnv.MAGIC_LINK_SECRET || require('crypto').createHmac('sha256', parsedEnv.JWT_SECRET || 'fallback').update('identifikte_magic_link').digest('hex'),
  PUBLIC_API_URL: parsedEnv.PUBLIC_API_URL?.trim() || null,
  MERCADOPAGO_CURRENCY_ID: parsedEnv.MERCADOPAGO_CURRENCY_ID?.trim() || 'ARS',
  LOG_LEVEL: parsedEnv.LOG_LEVEL?.trim() || 'info',
  SUPERADMIN_EMAIL: parsedEnv.SUPERADMIN_EMAIL?.trim() || null,
  SUPERADMIN_PASSWORD: parsedEnv.SUPERADMIN_PASSWORD || null,
  RESEND_API_KEY: parsedEnv.RESEND_API_KEY?.trim() || null,
  STORAGE_PROVIDER: parsedEnv.STORAGE_PROVIDER,
  STORAGE_BUCKET: parsedEnv.STORAGE_BUCKET || null,
  STORAGE_ENDPOINT: parsedEnv.STORAGE_ENDPOINT || null,
  STORAGE_REGION: parsedEnv.STORAGE_REGION || null,
  STORAGE_ACCESS_KEY: parsedEnv.STORAGE_ACCESS_KEY || null,
  STORAGE_SECRET_KEY: parsedEnv.STORAGE_SECRET_KEY || null,
  TRUST_PROXY_HOPS: parsedEnv.TRUST_PROXY_HOPS || 1, // Default to 1 for standard single proxy
  MFA_ENCRYPTION_KEY: parsedEnv.MFA_ENCRYPTION_KEY || null,
  MFA_ENCRYPTION_KEY_VERSION: parsedEnv.MFA_ENCRYPTION_KEY_VERSION,
  MFA_ENCRYPTION_PREVIOUS_KEYS: parsedEnv.MFA_ENCRYPTION_PREVIOUS_KEYS || null,
  MFA_ENCRYPTION_LEGACY_KEY: parsedEnv.MFA_ENCRYPTION_LEGACY_KEY || null,
  PERSISTED_CREDENTIALS_ENCRYPTION_KEY: parsedEnv.PERSISTED_CREDENTIALS_ENCRYPTION_KEY || null,
  PERSISTED_CREDENTIALS_KEY_VERSION: parsedEnv.PERSISTED_CREDENTIALS_KEY_VERSION,
  PERSISTED_CREDENTIALS_PREVIOUS_KEYS: parsedEnv.PERSISTED_CREDENTIALS_PREVIOUS_KEYS || null,
  PERSISTED_CREDENTIALS_LEGACY_JWT_SECRET: parsedEnv.PERSISTED_CREDENTIALS_LEGACY_JWT_SECRET || null,
  CONNECTOR_CREDENTIALS_ENCRYPTION_KEY: parsedEnv.CONNECTOR_CREDENTIALS_ENCRYPTION_KEY || null,
  CONNECTOR_CREDENTIALS_KEY_VERSION: parsedEnv.CONNECTOR_CREDENTIALS_KEY_VERSION,
  OAUTH_CONNECTOR_CALLBACK_URL: parsedEnv.OAUTH_CONNECTOR_CALLBACK_URL || null,
  RETENTION_ENABLED: parsedEnv.RETENTION_ENABLED === 'true',
  RETENTION_DRY_RUN: parsedEnv.RETENTION_DRY_RUN === 'true',
  RETENTION_BATCH_SIZE: parsedEnv.RETENTION_BATCH_SIZE,
  RETENTION_GPS_DAYS: parsedEnv.RETENTION_GPS_DAYS,
  RETENTION_SCANS_DAYS: parsedEnv.RETENTION_SCANS_DAYS,
  RETENTION_PRIVATE_FILES_DAYS: parsedEnv.RETENTION_PRIVATE_FILES_DAYS,
  RETENTION_REGISTRATION_PII_DAYS: parsedEnv.RETENTION_REGISTRATION_PII_DAYS,
  RETENTION_EXPORTS_HOURS: parsedEnv.RETENTION_EXPORTS_HOURS,
  RETENTION_AUDIT_DAYS: parsedEnv.RETENTION_AUDIT_DAYS,
  ALLOWED_ORIGINS: Array.from(allowedOrigins),
  MARKETING_ALLOWED_ORIGINS: Array.from(marketingAllowedOrigins),
  corsOptions,
  refreshCookieOptions,
  isDevelopment,
  isTest,
  isStaging,
  isProduction,
  normalizeOrigin,
};
