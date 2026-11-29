const {encrypt,decrypt}=require('../cryptoService');
const {AppError}=require('../../middleware/errorHandler');
const {FIELDS}=require('./cardDataAuditChanges');
const unavailable=()=>new AppError('La auditoría protegida del carnet no está disponible. No se completó la operación.',503,'CARD_DATA_AUDIT_UNAVAILABLE');
const sealCardAudit=(context,changes)=>{
 try{return encrypt(JSON.stringify({version:1,purpose:'card-data-audit',id:context.id,organizationId:context.organizationId,profileId:context.profileId,changes}));}
 catch{throw unavailable();}
};
const validChange=change=>FIELDS.includes(change?.field)
 &&['before','after'].every(side=>typeof change[side]?.value==='string'&&change[side].value.length<=1000
 &&['profile','correction','registration','default','not_recorded'].includes(change[side].source));
const openCardAudit=(context,ciphertext)=>{
 try{
  const payload=JSON.parse(decrypt(ciphertext));
  if(payload.version!==1||payload.purpose!=='card-data-audit'||payload.id!==context.id||payload.organizationId!==context.organizationId
   ||payload.profileId!==context.profileId||!Array.isArray(payload.changes)||!payload.changes.length||payload.changes.length>5
   ||!payload.changes.every(validChange)||new Set(payload.changes.map(change=>change.field)).size!==payload.changes.length)throw unavailable();
  return payload.changes;
 }catch{throw unavailable();}
};
module.exports={sealCardAudit,openCardAudit};
