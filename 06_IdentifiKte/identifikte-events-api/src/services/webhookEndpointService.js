const crypto = require('crypto');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { encrypt } = require('./cryptoService');
const { assertSupportedEventTypes } = require('./outboundWebhookRegistry');

const MAX_ENDPOINTS = 10;
const ALLOWED_FIELDS = new Set(['name', 'url', 'enabled', 'eventTypes']);

const validateUrl = (value) => {
  let parsed;
  try { parsed = new URL(String(value).trim()); } catch (_error) { throw new AppError('La URL del webhook no es válida.', 400, 'WEBHOOK_URL_INVALID'); }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.hash) {
    throw new AppError('El webhook debe usar HTTPS y no puede incluir credenciales ni fragmentos.', 400, 'WEBHOOK_URL_INVALID');
  }
  return parsed.toString();
};

const validateInput = (input = {}, { partial = false } = {}) => {
  const unknown = Object.keys(input).filter((key) => !ALLOWED_FIELDS.has(key));
  if (unknown.length) throw new AppError('La solicitud contiene campos no permitidos.', 400, 'WEBHOOK_INPUT_INVALID');
  const output = {};
  if (!partial || input.name !== undefined) {
    const name = String(input.name || '').trim();
    if (name.length < 1 || name.length > 120) throw new AppError('El nombre debe tener entre 1 y 120 caracteres.', 400, 'WEBHOOK_NAME_INVALID');
    output.name = name;
  }
  if (!partial || input.url !== undefined) output.url = validateUrl(input.url);
  if (input.enabled !== undefined) {
    if (typeof input.enabled !== 'boolean') throw new AppError('El estado enabled debe ser booleano.', 400, 'WEBHOOK_INPUT_INVALID');
    output.enabled = input.enabled;
  }
  if (!partial || input.eventTypes !== undefined) output.eventTypes = assertSupportedEventTypes(input.eventTypes);
  return output;
};

const toDto = (row) => ({
  id: row.id, name: row.name, url: row.url, enabled: row.enabled,
  eventTypes: row.event_types || [], createdAt: row.created_at, updatedAt: row.updated_at,
});

const list = async ({ organizationId, client = db }) => {
  const result = await client.query(`
    SELECT e.id, e.name, e.url, e.enabled, e.created_at, e.updated_at,
           COALESCE(array_agg(ee.event_type ORDER BY ee.event_type) FILTER (WHERE ee.event_type IS NOT NULL), '{}') AS event_types
    FROM webhook_endpoints e
    LEFT JOIN webhook_endpoint_events ee ON ee.webhook_endpoint_id = e.id AND ee.organization_id = e.organization_id
    WHERE e.organization_id = $1
    GROUP BY e.id
    ORDER BY e.created_at DESC
  `, [organizationId]);
  return result.rows.map(toDto);
};

const get = async ({ organizationId, id, client = db }) => {
  const result = await client.query(`
    SELECT e.id, e.name, e.url, e.enabled, e.created_at, e.updated_at,
           COALESCE(array_agg(ee.event_type ORDER BY ee.event_type) FILTER (WHERE ee.event_type IS NOT NULL), '{}') AS event_types
    FROM webhook_endpoints e
    LEFT JOIN webhook_endpoint_events ee ON ee.webhook_endpoint_id = e.id AND ee.organization_id = e.organization_id
    WHERE e.organization_id = $1 AND e.id = $2
    GROUP BY e.id
  `, [organizationId, id]);
  if (!result.rows[0]) throw new AppError('Webhook no encontrado.', 404, 'WEBHOOK_NOT_FOUND');
  return toDto(result.rows[0]);
};

const create = async ({ organizationId, createdBy, input, client = db }) => {
  const values = validateInput(input);
  const count = await client.query('SELECT COUNT(*)::int AS count FROM webhook_endpoints WHERE organization_id = $1', [organizationId]);
  if (count.rows[0].count >= MAX_ENDPOINTS) throw new AppError('Esta organización alcanzó el máximo de endpoints webhook.', 402, 'WEBHOOK_ENDPOINT_LIMIT_REACHED');
  const secret = `whsec_${crypto.randomBytes(32).toString('base64url')}`;
  const inserted = await client.query(`
    INSERT INTO webhook_endpoints (organization_id, name, url, secret_encrypted, enabled, created_by)
    VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, name, url, enabled, created_at, updated_at
  `, [organizationId, values.name, values.url, encrypt(secret), values.enabled ?? true, createdBy || null]);
  for (const eventType of values.eventTypes) {
    await client.query('INSERT INTO webhook_endpoint_events (organization_id, webhook_endpoint_id, event_type) VALUES ($1, $2, $3)', [organizationId, inserted.rows[0].id, eventType]);
  }
  return { ...toDto({ ...inserted.rows[0], event_types: values.eventTypes }), secretOnce: secret };
};

const update = async ({ organizationId, id, input, client = db }) => {
  const values = validateInput(input, { partial: true });
  if (!Object.keys(values).length) throw new AppError('No hay cambios para actualizar.', 400, 'WEBHOOK_NO_CHANGES');
  const existing = await get({ organizationId, id, client });
  const updates = [], params = [organizationId, id];
  if (values.name !== undefined) { params.push(values.name); updates.push(`name = $${params.length}`); }
  if (values.url !== undefined) { params.push(values.url); updates.push(`url = $${params.length}`); }
  if (values.enabled !== undefined) { params.push(values.enabled); updates.push(`enabled = $${params.length}`); updates.push(values.enabled ? 'disabled_at = NULL' : 'disabled_at = NOW()'); }
  updates.push('updated_at = NOW()');
  await client.query(`UPDATE webhook_endpoints SET ${updates.join(', ')} WHERE organization_id = $1 AND id = $2`, params);
  if (values.eventTypes !== undefined) {
    await client.query('DELETE FROM webhook_endpoint_events WHERE organization_id = $1 AND webhook_endpoint_id = $2', [organizationId, id]);
    for (const eventType of values.eventTypes) await client.query('INSERT INTO webhook_endpoint_events (organization_id, webhook_endpoint_id, event_type) VALUES ($1, $2, $3)', [organizationId, id, eventType]);
  }
  return get({ organizationId, id, client });
};

const rotateSecret = async ({ organizationId, id, client = db }) => {
  const secret = `whsec_${crypto.randomBytes(32).toString('base64url')}`;
  const result = await client.query(`
    UPDATE webhook_endpoints SET secret_encrypted = $3, secret_version = secret_version + 1,
      secret_rotated_at = NOW(), updated_at = NOW()
    WHERE organization_id = $1 AND id = $2
    RETURNING id, name, url, enabled, created_at, updated_at
  `, [organizationId, id, encrypt(secret)]);
  if (!result.rows[0]) throw new AppError('Webhook no encontrado.', 404, 'WEBHOOK_NOT_FOUND');
  return { ...toDto({ ...result.rows[0], event_types: [] }), secretOnce: secret };
};

const getDeliveryMaterial = async ({ organizationId, id, client = db }) => {
  const result = await client.query(`SELECT id, url, enabled, secret_encrypted, secret_version FROM webhook_endpoints WHERE organization_id = $1 AND id = $2`, [organizationId, id]);
  if (!result.rows[0]) throw new AppError('Webhook no encontrado.', 404, 'WEBHOOK_NOT_FOUND');
  return result.rows[0];
};

module.exports = { MAX_ENDPOINTS, validateUrl, validateInput, list, get, create, update, rotateSecret, getDeliveryMaterial };
