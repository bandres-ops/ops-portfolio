const { documentConflict,documentFrom,normalizeDocument,linkedDocumentValues }=require('./documentIdentity');
const { AppError }=require('../../middleware/errorHandler');
const applyDocumentBlocks = async (client,organizationId,items) => {
 if(!items.length)return items;
 const rows=(await client.query(`SELECT participant_profile_id,additional_data FROM registrations WHERE organization_id=$1
  AND participant_profile_id=ANY($2::uuid[]) AND deleted_at IS NULL`,[organizationId,items.map(item=>item.profileId)])).rows;
 const grouped=new Map();
 for(const row of rows){if(!grouped.has(row.participant_profile_id))grouped.set(row.participant_profile_id,[]);grouped.get(row.participant_profile_id).push(row);}
 return items.map(item=>documentConflict(grouped.get(item.profileId)||[])?{...item,classification:'BLOCKED_IDENTITY_DOCUMENT',operation:null,blockedReason:'DNI distintos entre inscripciones vinculadas. Revisá Identidad.'}:item);
};
const assertCompatibleDocumentLink = async (client,organizationId,profile,registration) => {
 const linked=(await client.query(`SELECT additional_data FROM registrations WHERE organization_id=$1 AND participant_profile_id=$2
  AND id<>$3 AND deleted_at IS NULL`,[organizationId,profile.id,registration.id])).rows;
 const current=linkedDocumentValues(linked),incoming=normalizeDocument(documentFrom(registration));
 const card=normalizeDocument(profile.card_data?.document_number);
 const expected=new Set([...current,card].filter(Boolean));
 if(current.length>1||(incoming&&expected.size&&[...expected].some(value=>value!==incoming))){
   throw new AppError('El DNI no coincide con el perfil elegido. Revisá Identidad antes de vincular; no se modificó la inscripción.',409,'REGISTRATION_PROFILE_DOCUMENT_CONFLICT');
 }
};
module.exports={applyDocumentBlocks,assertCompatibleDocumentLink};
