const { AppError } = require('../middleware/errorHandler');
const { recordAuditLog } = require('./auditLogger');
const { resolveCardPersonalData, resolveCardSettings } = require('../../../shared/cardData.cjs');
const { documentConflict } = require('./identity/documentIdentity');
const {buildCardDataChanges}=require('./audit/cardDataAuditChanges');
const privateAudit=require('./audit/cardDataAuditService');
const loadPersonalData = async ({ client, organizationId, profiles, requireConsistentName = false }) => {
  if (!profiles.length) return new Map();
  const registrations = await client.query(`SELECT participant_profile_id,full_name,additional_data FROM registrations
    WHERE organization_id=$1 AND participant_profile_id=ANY($2::uuid[]) AND deleted_at IS NULL
    ORDER BY updated_at DESC,created_at DESC,id DESC`, [organizationId, profiles.map(p => p.id)]);
  return new Map(profiles.map(profile => {
    const linked = registrations.rows.filter(row => row.participant_profile_id === profile.id);
    if (requireConsistentName && documentConflict(linked)) {
      throw new AppError('Hay DNI distintos en las inscripciones de este perfil. Revisá Identidad antes de emitir o imprimir. Una corrección del carnet no elimina el conflicto de origen.',409,'CARD_PRINT_PARTICIPANT_DOCUMENT_CONFLICT');
    }
    const normalizeName = value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (requireConsistentName && profile.card_data?._name_override !== true && linked.some(row => normalizeName(row.full_name) !== normalizeName(profile.full_name))) {
      throw new AppError('El nombre del perfil no coincide con sus inscripciones. Revisá los datos del carnet en Participantes antes de imprimir.', 409, 'CARD_PRINT_PARTICIPANT_NAME_MISMATCH');
    }
    return [profile.id, resolveCardPersonalData(profile, linked)];
  }));
};
const updatePersonalData = async ({ client, organizationId, profileId, actor, input }) => {
  const profile=(await client.query('SELECT id,full_name,card_data FROM organization_participant_profiles WHERE id=$1 AND organization_id=$2 FOR UPDATE',[profileId,organizationId])).rows[0];
  if(!profile)throw new AppError('Participante no encontrado.',404,'PARTICIPANT_PROFILE_NOT_FOUND');
  const resolved=(await loadPersonalData({client,organizationId,profiles:[profile]})).get(profileId);
  const changes=buildCardDataChanges(profile,resolved,input);
  if(!changes.length)return{updated:true};
  const auditRecord=privateAudit.prepare(organizationId,profileId,changes);
  const { full_name, ...cardData } = input;
  if (full_name) cardData._name_override = true;
  const result = await client.query(`UPDATE organization_participant_profiles SET full_name=COALESCE($3,full_name),card_data=(card_data || $4::jsonb) || jsonb_build_object('_revision',gen_random_uuid()::text),updated_at=NOW()
    WHERE id=$1 AND organization_id=$2 RETURNING id`, [profileId, organizationId, full_name || null, JSON.stringify(cardData)]);
  if (!result.rows[0]) throw new AppError('Participante no encontrado.', 404, 'PARTICIPANT_PROFILE_NOT_FOUND');
  await privateAudit.save(client,auditRecord,actor);
  return { updated: true };
};
const getSettings = async ({ client, organizationId }) => {
  const result = await client.query('SELECT branding FROM organizations WHERE id=$1', [organizationId]);
  return resolveCardSettings(result.rows[0]?.branding || {});
};
const updateSettings = async ({ client, organizationId, actor, input }) => {
  await client.query(`UPDATE organizations SET branding=jsonb_set(COALESCE(branding,'{}'::jsonb),'{card_settings}',$2::jsonb,true),updated_at=NOW() WHERE id=$1`, [organizationId, JSON.stringify(input)]);
  await recordAuditLog({ client, organizationId, userId: actor.id, role: actor.role, action: 'organization.card_settings_updated', entity: 'organization', entityId: organizationId, details: { fields: Object.keys(input) } });
  return input;
};
module.exports = { loadPersonalData, updatePersonalData, getSettings, updateSettings };
