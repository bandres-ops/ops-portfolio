const crypto = require('crypto');
const db = require('../config/database');
const { runWithTenantContext, runWithGlobalContext } = require('../middleware/tenantContext');

const DEFAULT_TTL_SECONDS = 300;
const getPrivateFileTtlSeconds = () => Math.min(
  900,
  Math.max(30, Number(process.env.PRIVATE_FILE_URL_TTL_SECONDS) || DEFAULT_TTL_SECONDS)
);

const getSigningSecret = () => {
  const secret = process.env.UPLOAD_SIGNING_SECRET || process.env.JWT_SECRET;
  if (!secret) throw new Error('UPLOAD_SIGNING_SECRET or JWT_SECRET is required');
  return secret;
};

const normalizeUploadKey = (value) => {
  if (typeof value !== 'string' || !value.trim()) return null;
  let key = value.trim();
  try { key = decodeURIComponent(key); } catch { return null; }
  key = key.replace(/^\/+/, '');
  if (key.includes('..') || key.includes('\\') || key.includes('\0') || !/^[A-Za-z0-9][A-Za-z0-9/_-]*\.[A-Za-z0-9]+$/.test(key)) return null;
  return key;
};

const isPublicUploadKey = (key) => {
  const normalized = normalizeUploadKey(key);
  if (!normalized) return false;
  const filename = normalized.split('/').pop();
  return filename.startsWith('logo-') || filename.startsWith('cover-') || filename.startsWith('public-');
};

const signPayload = (payload, secret = getSigningSecret()) =>
  crypto.createHmac('sha256', secret).update(payload).digest('base64url');

const createSignedUploadToken = ({ key, organizationId, ttlSeconds = DEFAULT_TTL_SECONDS, expiresAt, secret } = {}) => {
  const normalizedKey = normalizeUploadKey(key);
  if (!normalizedKey || !organizationId) throw new Error('Upload key and organization are required');
  const exp = Number(expiresAt || Math.floor(Date.now() / 1000) + ttlSeconds);
  const payload = Buffer.from(JSON.stringify({ k: normalizedKey, o: String(organizationId), exp })).toString('base64url');
  return `v1.${payload}.${signPayload(payload, secret)}`;
};

const verifySignedUploadToken = (token, { key, now = Math.floor(Date.now() / 1000), secret } = {}) => {
  const normalizedKey = normalizeUploadKey(key);
  if (typeof token !== 'string' || !normalizedKey) return { valid: false, reason: 'INVALID_SIGNATURE' };
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return { valid: false, reason: 'INVALID_SIGNATURE' };
  const [, encodedPayload, receivedSignature] = parts;
  const expectedSignature = signPayload(encodedPayload, secret);
  const received = Buffer.from(receivedSignature);
  const expected = Buffer.from(expectedSignature);
  if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) return { valid: false, reason: 'INVALID_SIGNATURE' };
  let payload;
  try { payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')); } catch { return { valid: false, reason: 'INVALID_SIGNATURE' }; }
  if (payload.k !== normalizedKey || !payload.o || Number(payload.exp) <= now) return { valid: false, reason: Number(payload.exp) <= now ? 'EXPIRED' : 'INVALID_SIGNATURE' };
  return { valid: true, organizationId: String(payload.o), expiresAt: Number(payload.exp) };
};

const uploadKeyLike = (key) => `%/uploads/${key.replace(/^uploads\//, '')}%`;

const findUploadOwnership = async (key, organizationId, { global = false } = {}) => {
  const normalizedKey = normalizeUploadKey(key);
  if (!normalizedKey) return null;
  const params = [normalizedKey, uploadKeyLike(normalizedKey)];
  const organizationClause = global ? '' : 'AND sf.organization_id = $3';
  if (!global) params.push(String(organizationId));
  const result = await db.query(`
    SELECT * FROM (
      SELECT sf.organization_id, sf.event_id, sf.registration_id, sf.attendee_id,
             sf.classification, 'stored_file' AS source, 0 AS priority, sf.object_key
      FROM stored_files sf
        WHERE (sf.object_key = SELECT sf.organization_id, sf.event_id, sf.registration_id, sf.attendee_id,
             sf.classification, 'stored_file' AS source, 0 AS priority
          OR sf.object_key = 'uploads/' || regexp_replace(SELECT sf.organization_id, sf.event_id, sf.registration_id, sf.attendee_id,
             sf.classification, 'stored_file' AS source, 0 AS priority, '^uploads/', '')) ${organizationClause}
      UNION ALL
      SELECT e.organization_id, e.id AS event_id, NULL::uuid AS registration_id, NULL::uuid AS attendee_id,
             'PUBLIC_ASSET' AS classification, 'event_asset' AS source, 1 AS priority, NULL::text AS object_key
      FROM events e
        WHERE (e.settings->>'logo_url' LIKE $2 OR e.settings->>'coverUrl' LIKE $2)
          ${global ? '' : 'AND e.organization_id = $3'}
      UNION ALL
      SELECT o.id AS organization_id, NULL::uuid AS event_id, NULL::uuid AS registration_id, NULL::uuid AS attendee_id,
             'PUBLIC_ASSET' AS classification, 'organization_asset' AS source, 2 AS priority, NULL::text AS object_key
      FROM organizations o
        WHERE (o.branding->>'logo_url' LIKE $2 OR o.logo_url LIKE $2) ${global ? '' : 'AND o.id = $3'}
      UNION ALL
      SELECT r.organization_id, r.event_id, r.id AS registration_id, NULL::uuid AS attendee_id,
             'SENSITIVE_PRIVATE' AS classification, 'registration' AS source, 3 AS priority, NULL::text AS object_key
      FROM registrations r
        WHERE r.additional_data::text LIKE $2 ${global ? '' : 'AND r.organization_id = $3'}
    ) owners
    ORDER BY priority
    LIMIT 1
  `, params);
  return result.rows[0] || null;
};

const canAccessUpload = async (key, user) => {
  const normalizedKey = normalizeUploadKey(key);
  if (!normalizedKey || !user) return false;
  const isGlobal = user.role === 'superadmin' || user.role === 'saas_owner' || (user.role === 'signed-upload' && user.organizationId === 'global');
  if (!isGlobal && !user.organizationId) return false;
  const run = isGlobal
    ? (fn) => runWithGlobalContext({
      actor: user.role === 'superadmin' || user.role === 'saas_owner'
        ? { role: user.role, id: user.id }
        : { type: 'system_auth', name: 'signed-upload' },
      reason: 'authorized-upload-access',
    }, fn)
    : (fn) => runWithTenantContext({ scope: 'tenant', organizationId: String(user.organizationId) }, fn);
  return run(async () => {
    const owner = await findUploadOwnership(normalizedKey, user.organizationId, { global: isGlobal });
    if (!owner || (!isGlobal && String(owner.organization_id) !== String(user.organizationId))) return false;
    if (user.role === 'attendee') {
      const attendeeId = user.attendeeId || user.attendee_id || user.id;
      return owner.classification === 'ATTENDEE_PRIVATE'
        && owner.attendee_id
        && String(owner.attendee_id) === String(attendeeId);
    }
    if (isGlobal || user.role !== 'staff') return true;

    if (!owner.event_id) return false;
    const staffResult = await db.query(
      `SELECT permissions FROM staff
       WHERE event_id = $1 AND user_id = $2 AND organization_id = $3 AND status = 'active'
       LIMIT 1`,
      [owner.event_id, user.id, user.organizationId]
    );
    const permissions = staffResult.rows[0]?.permissions || {};
    if (permissions['*'] || permissions['files.read'] === true) {
      return owner.classification !== 'SENSITIVE_PRIVATE' || permissions['files.read_sensitive'] === true;
    }
    return false;
  });
};

const resolvePublicBrandingUploadKey = async (key) => runWithGlobalContext(
  { actor: { type: 'system_auth' }, reason: 'resolve-public-branding-asset' },
  async () => {
    const owner = await findUploadOwnership(key, null, { global: true });
    if (!owner || owner.classification !== 'PUBLIC_ASSET') return null;
    return owner.object_key || normalizeUploadKey(key);
  }
);

const isPublicBrandingUpload = async (key) => Boolean(await resolvePublicBrandingUploadKey(key));

module.exports = {
  DEFAULT_TTL_SECONDS,
  getPrivateFileTtlSeconds,
  normalizeUploadKey,
  isPublicUploadKey,
  createSignedUploadToken,
  verifySignedUploadToken,
  findUploadOwnership,
  canAccessUpload,
  isPublicBrandingUpload,
  resolvePublicBrandingUploadKey,
};

