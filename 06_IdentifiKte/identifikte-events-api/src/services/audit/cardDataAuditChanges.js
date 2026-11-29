const {AppError}=require('../../middleware/errorHandler');
const FIELD_LIMITS=Object.freeze({full_name:200,document_number:40,emergency_contact_name:160,emergency_contact_phone:60,credential_role:40});
const FIELDS=Object.freeze(Object.keys(FIELD_LIMITS));
const sourceFor=(profile,field,value)=>{
 if(field==='full_name')return profile.card_data?._name_override===true?'correction':'profile';
 if(Object.hasOwn(profile.card_data||{},field))return 'correction';
 if(field==='credential_role')return 'default';
 return value?'registration':'not_recorded';
};
const buildCardDataChanges=(profile,resolved,input)=>{
 if(!input||Array.isArray(input)||!Object.keys(input).length||Object.keys(input).some(field=>!FIELDS.includes(field))){
  throw new AppError('Campos de carnet no admitidos.',400,'INVALID_CARD_AUDIT_FIELDS');
 }
 const changes=[];
 for(const field of FIELDS){
  if(!Object.hasOwn(input,field))continue;
  const value=input[field];
  if(typeof value!=='string'||value.length>FIELD_LIMITS[field]||(field==='full_name'&&!value.trim())){
   throw new AppError('Datos de carnet no válidos.',400,'INVALID_CARD_AUDIT_VALUE');
  }
  const before=field==='full_name'?String(profile.full_name||''):String(resolved[field]||'');
  const beforeSource=sourceFor(profile,field,before);
  if(before!==value||beforeSource!=='correction')changes.push({field,before:{value:before,source:beforeSource},after:{value,source:'correction'}});
 }
 return changes;
};
module.exports={FIELDS,FIELD_LIMITS,buildCardDataChanges};
