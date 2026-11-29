const crypto=require('node:crypto');
const db=require('../../config/database');
const {AppError}=require('../../middleware/errorHandler');
const {recordAuditLog}=require('../auditLogger');
const repository=require('../../repositories/cardDataAuditRepository');
const {sealCardAudit,openCardAudit}=require('./cardDataAuditCrypto');
const prepare=(organizationId,profileId,changes)=>{
 organizationId=String(organizationId).toLowerCase();profileId=String(profileId).toLowerCase();
 const id=crypto.randomUUID(),fields=changes.map(change=>change.field);
 return{id,organizationId,profileId,fields,encrypted:sealCardAudit({id,organizationId,profileId},changes)};
};
const save=async(client,record,actor)=>{
 await repository.insert(client,{...record,actor});
 await recordAuditLog({client,organizationId:record.organizationId,userId:actor.id,role:actor.role,
  action:'participant.card_data_updated',entity:'participant_profile',entityId:record.profileId,details:{fields:record.fields,private_change_id:record.id}});
};
const assertAdmin=(organizationId,actor)=>{
 if(!actor?.id||!['owner','admin'].includes(actor.role)||actor.organizationId!==organizationId){
  throw new AppError('Acceso administrativo de esta organización requerido.',403,'FORBIDDEN');
 }
};
const list=(organizationId,profileId,page,actor)=>{
 assertAdmin(organizationId,actor);
 return db.withTenantTransaction(organizationId,client=>repository.list(client,organizationId,profileId,page));
};
const reveal=(organizationId,profileId,id,actor,purpose)=>{
 assertAdmin(organizationId,actor);
 if(!['verify_correction','resolve_identity_conflict','respond_to_participant'].includes(purpose))throw new AppError('Motivo de consulta no válido.',400,'INVALID_AUDIT_PURPOSE');
 return db.withTenantTransaction(organizationId,async client=>{
  const row=await repository.find(client,organizationId,profileId,id);
  const changes=openCardAudit({id:row.id,organizationId:row.organization_id,profileId:row.participant_profile_id},row.encrypted_changes);
  await repository.recordAccess(client,organizationId,id,actor.id,purpose);
  await recordAuditLog({client,organizationId,userId:actor.id,role:actor.role,action:'participant.card_data_history_viewed',
   entity:'participant_profile',entityId:profileId,details:{change_id:id,purpose}});
  return{changes};
 });
};
module.exports={prepare,save,list,reveal};
