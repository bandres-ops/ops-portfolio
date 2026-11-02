const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const files = [
  path.join(__dirname, '..', '.env.staging.example'),
  path.join(root, 'identifikte-admin', '.env.staging.example'),
  path.join(root, 'identifikte-attendee-web', '.env.staging.example'),
  path.join(root, 'identifikte-admin', 'staff-mobile', '.env.staging.example'),
];

const parse = (file) => Object.fromEntries(fs.readFileSync(file, 'utf8').split(/\r?\n/)
  .filter((line) => line && !line.trim().startsWith('#') && line.includes('='))
  .map((line) => {
    const index = line.indexOf('=');
    return [line.slice(0, index).trim(), line.slice(index + 1).trim()];
  }));

const fail = (message) => {
  console.error(`Staging config inválida: ${message}`);
  process.exitCode = 1;
};

const api = parse(files[0]);
for (const key of ['APP_ENV', 'DATABASE_URL', 'JWT_SECRET', 'JWT_REFRESH_SECRET', 'PERSISTED_CREDENTIALS_ENCRYPTION_KEY', 'PERSISTED_CREDENTIALS_KEY_VERSION', 'FRONTEND_URL', 'ADMIN_FRONTEND_URL', 'CORS_ALLOWED_ORIGINS', 'USE_REDIS', 'REDIS_URL', 'MERCADOPAGO_WEBHOOK_URL']) {
  if (!api[key]) fail(`falta ${key}`);
}
if (api.APP_ENV !== 'staging') fail('APP_ENV debe ser staging');
if (api.USE_REDIS !== 'true') fail('USE_REDIS debe ser true');
if (!/^rediss?:\/\//.test(api.REDIS_URL || '') || /localhost|127\.0\.0\.1/.test(api.REDIS_URL || '')) fail('REDIS_URL debe ser remoto y TCP');
if (/^(APP_USR-|APP_USR|LIVE)/.test(api.MERCADOPAGO_ACCESS_TOKEN || '')) fail('Mercado Pago productivo detectado');

for (const file of files) {
  const contents = fs.readFileSync(file, 'utf8');
  if (/localhost|127\.0\.0\.1|10\.0\.2\.2/.test(contents)) fail(`${path.relative(root, file)} contiene un fallback local`);
  if (/api\.identifikte\.com(?!\S*-staging)/.test(contents)) fail(`${path.relative(root, file)} contiene el host productivo`);
}

if (!process.exitCode) console.log('Staging config OK: perfiles separados y sin hosts locales/productivos.');
