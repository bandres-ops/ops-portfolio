const crypto = require('crypto');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { runWithGlobalContext } = require('../middleware/tenantContext');
const { hasFeature } = require('./billing/featureEntitlementService');
const { SUPPORTED_API_KEY_SCOPES } = require('./apiKeyRegistry');

const KEY_VERSION = 'v1';
const KEY_PREFIX = 'idk_live';
const HASH_VERSION = 'v1_hmac_sha256';
const DEFAULT_MAX_ACTIVE_KEYS = 20;
const DEFAULT_ROTATION_EXPIRY_DAYS = 90;
const NAME_MAX_LENGTH = 100;
const PREFIX_BYTES = 8;
const SECRET_BYTES = 32;
const PUBLIC_PART_LENGTH = Math.ceil((PREFIX_BYTES * 8) / 6);
const SECRET_PART_LENGTH = Math.ceil((SECRET_BYTES * 8) / 6);

const positiveEnv = (name, fallback) => {
  const value = Number.parseInt(process.env[name], 10);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

const getApiKeyLimits = () => ({ maxActiveKeys: positiveEnv('MAX_ACTIVE_API_KEYS_PER_ORG', DEFAULT_MAX_ACTIVE_KEYS) });

const getHashSecret = () => {
  const secret = String(process.env.API_KEY_HASH_SECRET || '');
  if (!secret) throw new AppError('La configuración segura de API keys no está disponible.', 503, 'API_KEY_HASH_SECRET_MISSING');
  return secret;
};

const normalizeName = (value) => {
  if (typeof value !== 'string') throw new AppError('El nombre de la API key es requerido.', 400, 'API_KEY_NAME_REQUIRED');
  const name = value.trim();
  if (!name) throw new AppError('El nombre de la API key es requerido.', 400, 'API_KEY_NAME_REQUIRED');
  if (name.length > NAME_MAX_LENGTH) throw new AppError(`El nombre no puede superar ${NAME_MAX_LENGTH} caracteres.`, 400, 'API_KEY_NAME_TOO_LONG');
  if (/\p{Cc}/u.test(name)) throw new AppError('El nombre contiene caracteres no permitidos.', 400, 'API_KEY_NAME_INVALID');
  return name;
};

const normalizeScopes = (value) => {
  if (!Array.isArray(value) || value.length === 0) throw new AppError('Selecciona al menos un permiso para la API key.', 400, 'API_KEY_SCOPES_REQUIRED');
  const scopes = [...new Set(value.map((scope) => String(scope).trim()))].filter(Boolean);
  if (scopes.some((scope) => !SUPPORTED_API_KEY_SCOPES.includes(scope))) {
    throw new AppError('La API key contiene permisos no soportados.', 400, 'API_KEY_SCOPE_INVALID');
  }
  return scopes;
};

const normalizeExpiry = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) throw new AppError('La fecha de expiración debe ser válida y futura.', 400, 'API_KEY_EXPIRY_INVALID');
  return date;
};

const buildApiKey = () => {
  const publicPart = crypto.randomBytes(PREFIX_BYTES).toString('base64url');
  const secretPart = crypto.randomBytes(SECRET_BYTES).toString('base64url');
  const prefix = `${KEY_PREFIX}_${publicPart}`;
  return { prefix, value: `${prefix}_${secretPart}` };
};

const hashApiKey = (value) => crypto.createHmac('sha256', getHashSecret()).update(value, 'utf8').digest('hex');

const parseApiKey = (value) => {
  if (typeof value !== 'string' || value.length > 128) return null;
  const match = value.match(new RegExp(`^(idk_live)_([A-Za-z0-9_-]{${PUBLIC_PART_LENGTH}})_([A-Za-z0-9_-]{${SECRET_PART_LENGTH}})$`));
  if (!match) return null;
  return { version: KEY_VERSION, prefix: `${match[1]}_${match[2]}`, value };
};

const hashesMatch = (suppliedHash, storedHash) => {
  if (typeof suppliedHash !== 'string' || typeof storedHash !== 'string') return false;
  const supplied = Buffer.from(suppliedHash, 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  return supplied.length === stored.length && crypto.timingSafeEqual(supplied, stored);
};

const safeDto = (row) => ({
  id: row.id,
  name: row.name,
  prefix: row.prefix,
  scopes: row.scopes || [],
  createdAt: row.created_at,
  createdBy: row.created_by,
  expiresAt: row.expires_at,
  lastUsedAt: row.last_used_at,
  revokedAt: row.revoked_at,
  revokedBy: row.revoked_by,
  status: row.revoked_at ? 'REVOKED' : (row.expires_at && new Date(row.expires_at) <= new Date() ? 'EXPIRED' : 'ACTIVE'),
});

const columns = `id, organization_id, name, prefix, scopes, created_by, created_at,
  expires_at, last_used_at, revoked_at, revoked_by`;

const create = async ({ organizationId, createdBy, input = {}, client = db }) => {
  const name = normalizeName(input.name);
  const scopes = normalizeScopes(input.scopes);
  const expiresAt = normalizeExpiry(input.expiresAt ?? input.expires_at);
  const limits = getApiKeyLimits();
  await client.query('SELECT id FROM organizations WHERE id = $1 FOR UPDATE', [organizationId]);
  const countResult = await client.query(`SELECT COUNT(*)::int AS count FROM organization_api_keys WHERE organization_id = $1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW())`, [organizationId]);
  if (Number(countResult.rows[0]?.count || 0) >= limits.maxActiveKeys) throw new AppError(`La organización alcanzó el límite de ${limits.maxActiveKeys} API keys activas.`, 409, 'API_KEY_LIMIT_EXCEEDED');
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const generated = buildApiKey();
    try {
      const result = await client.query(`INSERT INTO organization_api_keys (organization_id, name, prefix, key_hash, hash_version, scopes, created_by, expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${columns}`, [organizationId, name, generated.prefix, hashApiKey(generated.value), HASH_VERSION, scopes, createdBy, expiresAt]);
      return { ...safeDto(result.rows[0]), apiKey: generated.value };
    } catch (error) {
      if (error.code === '23505' && attempt < 2) continue;
      throw error;
    }
  }
  throw new AppError('No se pudo generar una API key única.', 503, 'API_KEY_GENERATION_FAILED');
};

const list = async ({ organizationId, client = db }) => {
  const result = await client.query(`SELECT ${columns} FROM organization_api_keys WHERE organization_id = $1 ORDER BY created_at DESC`, [organizationId]);
  return result.rows.map(safeDto);
};

const get = async ({ organizationId, id, client = db }) => {
  const result = await client.query(`SELECT ${columns} FROM organization_api_keys WHERE organization_id = $1 AND id = $2 LIMIT 1`, [organizationId, id]);
  if (!result.rows[0]) throw new AppError('API key no encontrada.', 404, 'API_KEY_NOT_FOUND');
  return safeDto(result.rows[0]);
};

const getRow = async ({ organizationId, id, client = db }) => {
  const result = await client.query(`SELECT ${columns}, key_hash, hash_version FROM organization_api_keys WHERE organization_id = $1 AND id = $2 LIMIT 1`, [organizationId, id]);
  if (!result.rows[0]) throw new AppError('API key no encontrada.', 404, 'API_KEY_NOT_FOUND');
  return result.rows[0];
};

const assertMutable = (row) => {
  if (row.revoked_at) throw new AppError('Una API key revocada no puede modificarse.', 409, 'API_KEY_REVOKED');
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) throw new AppError('Una API key expirada no puede reactivarse ni extenderse. Crea una nueva clave.', 409, 'API_KEY_EXPIRED');
};

const update = async ({ organizationId, id, input = {}, client = db }) => {
  const row = await getRow({ organizationId, id, client });
  assertMutable(row);
  const allowed = Object.keys(input);
  const unknown = allowed.filter((key) => !['name', 'scopes', 'expiresAt', 'expires_at'].includes(key));
  if (unknown.length) throw new AppError('La actualización contiene campos no permitidos.', 400, 'API_KEY_FIELD_NOT_ALLOWED');
  const name = input.name === undefined ? row.name : normalizeName(input.name);
  const scopes = input.scopes === undefined ? row.scopes : normalizeScopes(input.scopes);
  const currentScopes = new Set(row.scopes || []);
  if ([...new Set(scopes)].some((scope) => !currentScopes.has(scope))) {
    throw new AppError('Para agregar permisos debes rotar esta API key.', 409, 'API_KEY_SCOPE_EXPANSION_REQUIRES_ROTATION');
  }
  const expiresAt = input.expiresAt === undefined && input.expires_at === undefined ? row.expires_at : normalizeExpiry(input.expiresAt ?? input.expires_at);
  if (row.expires_at && expiresAt && new Date(expiresAt).getTime() > new Date(row.expires_at).getTime()) {
    throw new AppError('La expiración solo puede acortarse. Para extenderla, rota la API key.', 409, 'API_KEY_EXPIRY_EXTENSION_REQUIRES_ROTATION');
  }
  const result = await client.query(`UPDATE organization_api_keys SET name = $1, scopes = $2, expires_at = $3 WHERE organization_id = $4 AND id = $5 RETURNING ${columns}`, [name, scopes, expiresAt, organizationId, id]);
  return { before: safeDto(row), after: safeDto(result.rows[0]) };
};

const revoke = async ({ organizationId, id, revokedBy, client = db }) => {
  const result = await client.query(`UPDATE organization_api_keys SET revoked_at = COALESCE(revoked_at, NOW()), revoked_by = COALESCE(revoked_by, $1) WHERE organization_id = $2 AND id = $3 RETURNING ${columns}`, [revokedBy, organizationId, id]);
  if (!result.rows[0]) throw new AppError('API key no encontrada.', 404, 'API_KEY_NOT_FOUND');
  return safeDto(result.rows[0]);
};

const rotate = async ({ organizationId, id, createdBy, input = {}, client = db }) => {
  const oldRow = await getRow({ organizationId, id, client });
  const oldExpiry = oldRow.expires_at && new Date(oldRow.expires_at).getTime() > Date.now() ? oldRow.expires_at : null;
  const replacementInput = {
    name: oldRow.name,
    scopes: oldRow.scopes,
    expiresAt: input.expiresAt ?? input.expires_at ?? oldExpiry ?? new Date(Date.now() + DEFAULT_ROTATION_EXPIRY_DAYS * 86400000).toISOString(),
  };
  const replacement = await create({ organizationId, createdBy, input: replacementInput, client });
  return { old: safeDto(oldRow), replacement };
};

const authenticate = async (credential) => {
  const parsed = parseApiKey(credential);
  if (!parsed) throw new AppError('Invalid or inactive API key.', 401, 'invalid_api_key');

  return runWithGlobalContext({ actor: { type: 'system_auth' }, reason: 'api-key-prefix-lookup' }, async () => {
    const result = await db.query(
      `SELECT k.id, k.organization_id, k.prefix, k.key_hash, k.hash_version, k.scopes,
              k.expires_at, k.revoked_at, o.status AS organization_status
       FROM organization_api_keys k
       JOIN organizations o ON o.id = k.organization_id
       WHERE k.prefix = $1 LIMIT 1`,
      [parsed.prefix]
    );
    const candidate = result.rows[0];
    if (!candidate || candidate.hash_version !== HASH_VERSION || !hashesMatch(hashApiKey(parsed.value), candidate.key_hash)) {
      throw new AppError('Invalid or inactive API key.', 401, 'invalid_api_key');
    }
    if (candidate.revoked_at || (candidate.expires_at && new Date(candidate.expires_at).getTime() <= Date.now()) || candidate.organization_status !== 'active') {
      throw new AppError('Invalid or inactive API key.', 401, 'invalid_api_key');
    }
    if (!(await hasFeature(candidate.organization_id, null, 'CUSTOM_INTEGRATIONS'))) {
      throw new AppError('Invalid or inactive API key.', 401, 'invalid_api_key');
    }
    try {
      await db.query(
        `UPDATE organization_api_keys SET last_used_at = NOW()
         WHERE id = $1 AND (last_used_at IS NULL OR last_used_at < NOW() - INTERVAL '5 minutes')`,
        [candidate.id]
      );
    } catch {
      // last_used_at is observability only; a valid credential must not fail closed here.
    }
    return {
      type: 'API_KEY',
      organizationId: candidate.organization_id,
      apiKeyId: candidate.id,
      scopes: Array.isArray(candidate.scopes) ? candidate.scopes : [],
      prefix: candidate.prefix,
      authenticationMethod: 'api_key',
    };
  });
};

module.exports = { KEY_VERSION, KEY_PREFIX, HASH_VERSION, SUPPORTED_API_KEY_SCOPES, getApiKeyLimits, normalizeName, normalizeScopes, normalizeExpiry, buildApiKey, hashApiKey, parseApiKey, hashesMatch, safeDto, create, list, get, update, revoke, rotate, authenticate };
