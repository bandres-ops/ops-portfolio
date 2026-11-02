const { reencrypt, needsMigration } = require('./cryptoService');

const EMAIL_SECRET_FIELDS = new Set(['encryptedMagicToken', 'encryptedToken', 'encryptedVerifyUrl']);

const migrateEmailPayload = (payload) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return { value: payload, changed: false };
  let changed = false;
  const value = { ...payload };
  for (const field of EMAIL_SECRET_FIELDS) {
    if (typeof value[field] === 'string' && needsMigration(value[field])) {
      value[field] = reencrypt(value[field]);
      changed = true;
    }
  }
  return { value, changed };
};

const migrateSystemSetting = (key, rawValue) => {
  const value = rawValue && typeof rawValue === 'object' ? { ...rawValue } : rawValue;
  if (!value || typeof value !== 'object') return { value, changed: false };
  if (key === 'global_billing' && typeof value.mercadopago_token === 'string' && needsMigration(value.mercadopago_token)) {
    value.mercadopago_token = reencrypt(value.mercadopago_token);
    return { value, changed: true };
  }
  if (key === 'global_email' && value.credentials) {
    if (typeof value.credentials.encrypted === 'string' && needsMigration(value.credentials.encrypted)) {
      value.credentials = { encrypted: reencrypt(value.credentials.encrypted) };
      return { value, changed: true };
    }
    if (typeof value.credentials.encrypted === 'string') {
      return { value, changed: false };
    }
    // Very old installations stored this object in plaintext. The migration
    // encrypts it as one authenticated payload without ever logging it.
    if (typeof value.credentials === 'object' && Object.keys(value.credentials).length > 0) {
      value.credentials = { encrypted: reencrypt(JSON.stringify(value.credentials)) };
      return { value, changed: true };
    }
  }
  return { value, changed: false };
};

const migratePersistedCredentials = async (client, { apply = false } = {}) => {
  const stats = { candidates: 0, migrated: 0, alreadyCurrent: 0 };
  const migrateColumn = async ({ select, update, fields, transform = null }) => {
    const result = await client.query(select);
    for (const row of result.rows) {
      const values = transform ? transform(row) : fields.map((field) => row[field]);
      const changed = transform ? values.changed : values.some((value) => value && needsMigration(value));
      stats.candidates += 1;
      if (!changed) { stats.alreadyCurrent += 1; continue; }
      const migratedValues = transform ? [values.value] : values.map((value) => (value ? reencrypt(value) : value));
      // Decryption of every field happens before its UPDATE. Any failure rejects
      // the enclosing database transaction, so apply mode never commits partial data.
      if (apply) await client.query(update, [...migratedValues, row.id]);
      stats.migrated += 1;
    }
  };

  await migrateColumn({
    select: 'SELECT id, mp_access_token, mp_refresh_token FROM billing_details WHERE mp_access_token IS NOT NULL OR mp_refresh_token IS NOT NULL FOR UPDATE',
    update: 'UPDATE billing_details SET mp_access_token = $1, mp_refresh_token = $2, updated_at = NOW() WHERE id = $3',
    fields: ['mp_access_token', 'mp_refresh_token'],
  });
  await migrateColumn({
    select: 'SELECT id, custom_domain_verification_token FROM organizations WHERE custom_domain_verification_token IS NOT NULL FOR UPDATE',
    update: 'UPDATE organizations SET custom_domain_verification_token = $1, updated_at = NOW() WHERE id = $2',
    fields: ['custom_domain_verification_token'],
  });
  await migrateColumn({
    select: 'SELECT id, secret_encrypted FROM webhook_endpoints FOR UPDATE',
    update: 'UPDATE webhook_endpoints SET secret_encrypted = $1, updated_at = NOW() WHERE id = $2',
    fields: ['secret_encrypted'],
  });
  await migrateColumn({
    select: 'SELECT id, secret_encrypted_snapshot FROM webhook_deliveries FOR UPDATE',
    update: 'UPDATE webhook_deliveries SET secret_encrypted_snapshot = $1, updated_at = NOW() WHERE id = $2',
    fields: ['secret_encrypted_snapshot'],
  });
  await migrateColumn({
    select: "SELECT key AS id, key, value FROM system_settings WHERE key IN ('global_billing', 'global_email') FOR UPDATE",
    update: 'UPDATE system_settings SET value = $1::jsonb, updated_at = NOW() WHERE key = $2',
    fields: [],
    transform: (row) => migrateSystemSetting(row.key, row.value),
  });
  await migrateColumn({
    select: "SELECT id, payload FROM email_jobs WHERE payload ?| ARRAY['encryptedMagicToken', 'encryptedToken', 'encryptedVerifyUrl'] FOR UPDATE",
    update: 'UPDATE email_jobs SET payload = $1::jsonb, updated_at = NOW() WHERE id = $2',
    fields: [],
    transform: (row) => migrateEmailPayload(row.payload),
  });
  return stats;
};

module.exports = { EMAIL_SECRET_FIELDS, migrateEmailPayload, migrateSystemSetting, migratePersistedCredentials };
