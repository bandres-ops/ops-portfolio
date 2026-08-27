const crypto = require('crypto');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const normalize = (value, field, max) => {
  if (typeof value !== 'string' || !value.trim()) throw new AppError(`${field} es requerido.`, 400, 'INTEGRATION_REQUEST_FIELD_REQUIRED');
  const result = value.trim();
  if (result.length > max) throw new AppError(`${field} supera el máximo permitido.`, 400, 'INTEGRATION_REQUEST_FIELD_TOO_LONG');
  return result;
};

const create = async ({ organizationId, createdBy, input = {}, client = db }) => {
  const providerName = normalize(input.providerName, 'El nombre de la integración', 120);
  const description = normalize(input.description, 'La descripción', 1000);
  const result = await client.query(`INSERT INTO organization_integration_requests (id, organization_id, provider_name, description, status, created_by) VALUES ($1, $2, $3, $4, 'PENDING', $5) RETURNING id, provider_name, description, status, created_at`, [crypto.randomUUID(), organizationId, providerName, description, createdBy]);
  return result.rows[0];
};

const list = async ({ organizationId, client = db }) => {
  const result = await client.query(`SELECT id, provider_name, description, status, created_at, updated_at FROM organization_integration_requests WHERE organization_id = $1 ORDER BY created_at DESC`, [organizationId]);
  return result.rows;
};

module.exports = { create, list };
