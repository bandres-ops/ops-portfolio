const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { encrypt } = require('../services/cryptoService');
const { sanitizeCredentialMetadata, encryptCredentials } = require('../services/emailCredentialStorage');

const DEFAULTS = {
  global_billing: { enabled: false, currency: 'ARS', marketplace_fee: 0, mercadopago_token: '' },
  global_email: { enabled: false, provider: 'smtp', from_email: '', credentials: {} },
  platform_access: { require_superadmin_mfa: false, session_duration_hours: 12, password_reset_ttl_minutes: 30 },
  platform_data: { audit_retention_days: 365, export_retention_hours: 48, privacy_contact: '' },
  platform_maintenance: { maintenance_mode: false, maintenance_message: '' },
  platform_features: { beta_features_enabled: false, release_channel: 'stable' },
};

const ensureDefaults = async (client = db) => {
  for (const [key, value] of Object.entries(DEFAULTS)) {
    await client.query('INSERT INTO system_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING', [key, value]);
  }
};

const publicValue = (key, value = {}) => {
  if (key === 'global_billing') return { ...DEFAULTS.global_billing, ...value, mercadopago_token: undefined, credential: { configured: Boolean(value.mercadopago_token), masked: value.mercadopago_token ? '•••• configurado' : null } };
  if (key === 'global_email') return { ...DEFAULTS.global_email, ...value, credentials: undefined, credential: sanitizeCredentialMetadata(value.credentials) };
  return { ...(DEFAULTS[key] || {}), ...value };
};

const getSettings = async (_req, res, next) => {
  try {
    await ensureDefaults();
    const { rows } = await db.query('SELECT key, value, updated_at FROM system_settings WHERE key = ANY($1::text[])', [Object.keys(DEFAULTS)]);
    res.json({ success: true, data: Object.fromEntries(rows.map((row) => [row.key, { ...publicValue(row.key, row.value), updated_at: row.updated_at }])) });
  } catch (err) { next(err); }
};

const updateSettings = async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN'); await ensureDefaults(client);
    for (const [key, value] of Object.entries(req.body)) {
      if (!Object.hasOwn(DEFAULTS, key)) continue;
      const clean = { ...value }; delete clean.credentials; delete clean.mercadopago_token;
      await client.query('UPDATE system_settings SET value = value || $2::jsonb, updated_at = NOW() WHERE key = $1', [key, JSON.stringify(clean)]);
    }
    await client.query('COMMIT'); req.auditDetails = { sections: Object.keys(req.body) };
    res.json({ success: true, message: 'Configuración de plataforma actualizada' });
  } catch (err) { await client.query('ROLLBACK'); next(err); } finally { client.release(); }
};

const updateCredential = async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const { provider, secret, credentials = {} } = req.body;
    if (!secret || String(secret).trim().length < 8) throw new AppError('Ingresá una credencial válida.', 400, 'CREDENTIAL_REQUIRED');
    await client.query('BEGIN'); await ensureDefaults(client);
    if (provider === 'mercadopago') {
      await client.query("UPDATE system_settings SET value = jsonb_set(value, '{mercadopago_token}', to_jsonb($1::text)), updated_at = NOW() WHERE key = 'global_billing'", [encrypt(String(secret).trim())]);
    } else if (provider === 'email') {
      await client.query("UPDATE system_settings SET value = jsonb_set(value, '{credentials}', $1::jsonb), updated_at = NOW() WHERE key = 'global_email'", [JSON.stringify(encryptCredentials({ ...credentials, pass: String(secret) }))]);
    } else throw new AppError('Proveedor no válido.', 400, 'INVALID_PROVIDER');
    await client.query('COMMIT'); req.auditDetails = { provider, credential_rotated: true };
    res.json({ success: true, message: 'Credencial actualizada de forma segura' });
  } catch (err) { await client.query('ROLLBACK'); next(err); } finally { client.release(); }
};

const validateCredential = async (req, res, next) => {
  try {
    const { provider } = req.body;
    const key = provider === 'mercadopago' ? 'global_billing' : provider === 'email' ? 'global_email' : null;
    if (!key) throw new AppError('Proveedor no válido.', 400, 'INVALID_PROVIDER');
    const { rows } = await db.query('SELECT value FROM system_settings WHERE key = $1', [key]);
    const configured = provider === 'mercadopago' ? Boolean(rows[0]?.value?.mercadopago_token) : Boolean(sanitizeCredentialMetadata(rows[0]?.value?.credentials)?.configured);
    if (!configured) throw new AppError('No hay una credencial configurada.', 400, 'CREDENTIAL_NOT_CONFIGURED');
    req.auditDetails = { provider, credential_validated: true };
    res.json({ success: true, data: { configured: true, checkedAt: new Date().toISOString() } });
  } catch (err) { next(err); }
};

module.exports = { getSettings, updateSettings, updateCredential, validateCredential };
