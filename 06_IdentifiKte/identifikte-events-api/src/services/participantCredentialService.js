const crypto = require('crypto');
const { AppError } = require('../middleware/errorHandler');
const { recordAuditLog, getRequestIp, getRequestUserAgent } = require('./auditLogger');

const PHYSICAL_CREDENTIAL = 'physical';

const hashToken = (token) => crypto.createHash('sha256').update(token, 'utf8').digest('hex');
const makePayload = (token) => `idk:p1:${token}`;
const safeReason = (reason) => (typeof reason === 'string'
  ? reason.replace(/(?:identifikte:)?idk:p1:[a-f0-9]{64}/gi, '[redacted credential]')
    .replace(/\b[a-f0-9]{64}\b/gi, '[redacted credential]')
  : null);

const assertClient = (client) => {
  if (!client?.query) throw new Error('An active tenant transaction client is required');
};

const writeAudit = async ({ client, organizationId, actor, req, action, credentialId, profileId, details = {} }) => {
  await recordAuditLog({
    userId: actor.id,
    role: actor.role,
    action,
    entity: 'participant_credential',
    entityId: credentialId,
    organizationId,
    ip: getRequestIp(req),
    userAgent: getRequestUserAgent(req),
    details: { participant_profile_id: profileId, ...details },
    client,
  });
};

const lockProfile = async (client, organizationId, profileId) => {
  const result = await client.query(
    `SELECT id
     FROM organization_participant_profiles
     WHERE id = $1 AND organization_id = $2
     FOR UPDATE`,
    [profileId, organizationId],
  );
  if (!result.rows[0]) throw new AppError('Perfil no encontrado', 404, 'PARTICIPANT_PROFILE_NOT_FOUND');
};

const findActivePhysical = async (client, organizationId, profileId, { lock = false } = {}) => {
  const result = await client.query(
    `SELECT id, organization_id, participant_profile_id, credential_type, status,
            issued_at, issued_by, revoked_at, revoked_by, revoke_reason, created_at
     FROM participant_credentials
     WHERE organization_id = $1 AND participant_profile_id = $2
       AND credential_type = 'physical' AND status = 'active'
     ${lock ? 'FOR UPDATE' : ''}`,
    [organizationId, profileId],
  );
  return result.rows[0] || null;
};

const insertCredential = async ({ client, organizationId, profileId, actor, req, auditAction = 'participant_credential.issued' }) => {
  const token = crypto.randomBytes(32).toString('hex');
  const result = await client.query(
    `INSERT INTO participant_credentials (
       organization_id, participant_profile_id, credential_type, token_hash, status, issued_by
     ) VALUES ($1, $2, $3, $4, 'active', $5)
     RETURNING id, organization_id, participant_profile_id, credential_type,
               status, issued_at, issued_by, created_at`,
    [organizationId, profileId, PHYSICAL_CREDENTIAL, hashToken(token), actor.id],
  );
  const credential = result.rows[0];
  if (auditAction) {
    await writeAudit({
      client, organizationId, actor, req,
      action: auditAction,
      credentialId: credential.id,
      profileId,
      details: { credential_type: credential.credential_type },
    });
  }
  return { credential, token, qrPayload: makePayload(token) };
};

const issuePhysicalCredential = async ({ client, organizationId, profileId, actor, req }) => {
  assertClient(client);
  await lockProfile(client, organizationId, profileId);
  if (await findActivePhysical(client, organizationId, profileId)) {
    throw new AppError('El perfil ya tiene una credencial física activa. Usa reemitir para reemplazarla.', 409, 'ACTIVE_PHYSICAL_CREDENTIAL_EXISTS');
  }
  try {
    return await insertCredential({ client, organizationId, profileId, actor, req });
  } catch (error) {
    if (error?.code === '23505' && error?.constraint === 'participant_credentials_one_active_physical_per_profile') {
      throw new AppError('El perfil ya tiene una credencial física activa.', 409, 'ACTIVE_PHYSICAL_CREDENTIAL_EXISTS');
    }
    throw error;
  }
};

const reissuePhysicalCredential = async ({ client, organizationId, profileId, actor, req, reason = null }) => {
  assertClient(client);
  reason = safeReason(reason);
  await lockProfile(client, organizationId, profileId);
  const previous = await findActivePhysical(client, organizationId, profileId, { lock: true });
  if (previous) {
    await client.query(
      `UPDATE participant_credentials
       SET status = 'revoked', revoked_at = NOW(), revoked_by = $1, revoke_reason = $2
       WHERE id = $3 AND organization_id = $4 AND status = 'active'`,
      [actor.id, reason, previous.id, organizationId],
    );
  }
  const issued = await insertCredential({ client, organizationId, profileId, actor, req, auditAction: null });
  await writeAudit({
    client, organizationId, actor, req,
    action: 'participant_credential.reissued',
    credentialId: issued.credential.id,
    profileId,
    details: {
      credential_type: PHYSICAL_CREDENTIAL,
      previous_credential_id: previous?.id || null,
      revoke_reason: reason,
    },
  });
  return { ...issued, revokedCredentialId: previous?.id || null };
};

const revokeCredential = async ({ client, organizationId, credentialId, actor, req, reason = null }) => {
  assertClient(client);
  reason = safeReason(reason);
  const candidate = await client.query(
    `SELECT participant_profile_id FROM participant_credentials
     WHERE id = $1 AND organization_id = $2`,
    [credentialId, organizationId],
  );
  if (!candidate.rows[0]) throw new AppError('Credencial no encontrada', 404, 'PARTICIPANT_CREDENTIAL_NOT_FOUND');
  const profileId = candidate.rows[0].participant_profile_id;
  await lockProfile(client, organizationId, profileId);
  const result = await client.query(
    `UPDATE participant_credentials
     SET status = 'revoked', revoked_at = NOW(), revoked_by = $1, revoke_reason = $2
     WHERE id = $3 AND organization_id = $4 AND participant_profile_id = $5 AND status = 'active'
     RETURNING id, organization_id, participant_profile_id, credential_type,
               status, issued_at, issued_by, revoked_at, revoked_by, revoke_reason, created_at`,
    [actor.id, reason, credentialId, organizationId, profileId],
  );
  if (!result.rows[0]) throw new AppError('La credencial ya está revocada', 409, 'CREDENTIAL_ALREADY_REVOKED');
  await writeAudit({
    client, organizationId, actor, req,
    action: 'participant_credential.revoked',
    credentialId,
    profileId,
    details: { credential_type: result.rows[0].credential_type, revoke_reason: reason },
  });
  return result.rows[0];
};

const listProfileCredentials = async ({ client, organizationId, profileId }) => {
  const profile = await client.query(
    `SELECT id FROM organization_participant_profiles
     WHERE id = $1 AND organization_id = $2`,
    [profileId, organizationId],
  );
  if (!profile.rows[0]) throw new AppError('Perfil no encontrado', 404, 'PARTICIPANT_PROFILE_NOT_FOUND');
  const result = await client.query(
    `SELECT id, organization_id, participant_profile_id, credential_type,
            status, issued_at, issued_by, revoked_at, revoked_by, revoke_reason, created_at
     FROM participant_credentials
     WHERE organization_id = $1 AND participant_profile_id = $2
     ORDER BY issued_at DESC, id DESC`,
    [organizationId, profileId],
  );
  return result.rows;
};

const resolveActiveCredential = async ({ client, organizationId, token }) => {
  const result = await client.query(
    `SELECT c.id AS credential_id, c.organization_id, c.participant_profile_id,
            p.full_name
     FROM participant_credentials c
     JOIN organization_participant_profiles p
       ON p.id = c.participant_profile_id AND p.organization_id = c.organization_id
     WHERE c.organization_id = $1 AND c.token_hash = $2
       AND c.credential_type = 'physical' AND c.status = 'active'
       AND p.organization_id = $1
     FOR SHARE OF c`,
    [organizationId, hashToken(token)],
  );
  return result.rows[0] || null;
};

module.exports = {
  hashToken,
  issuePhysicalCredential,
  reissuePhysicalCredential,
  revokeCredential,
  listProfileCredentials,
  resolveActiveCredential,
};
