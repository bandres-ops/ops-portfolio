const crypto=require('node:crypto');
const { normalizeDocument,documentFrom }=require('./documentIdentity');
const hash=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const entityFingerprint=entity=>hash({id:entity.id,profileId:entity.profileId,name:entity.name,cardDocument:entity.cardDocument,
 registrations:entity.registrations.map(row=>({id:row.id,name:row.name,document:row.document,eventId:row.eventId})).sort((a,b)=>a.id.localeCompare(b.id))});
const entityForProfile=profile=>({ id:profile.id,profileId:profile.id,name:profile.full_name,cardDocument:documentFrom({additional_data:profile.card_data||{}}),registrations:[],documents:new Set() });
const buildEntities = ({profiles,registrations}) => {
 const entities=new Map(profiles.map(profile=>['p:'+profile.id,entityForProfile(profile)]));
 for(const row of registrations) {
   const key=row.participant_profile_id?'p:'+row.participant_profile_id:'r:'+row.id;
   if(!entities.has(key)) entities.set(key,{id:row.participant_profile_id||row.id,profileId:row.participant_profile_id,name:row.full_name,cardDocument:'',registrations:[],documents:new Set()});
   const entity=entities.get(key),document=documentFrom(row),normalized=normalizeDocument(document);
   entity.registrations.push({id:row.id,eventId:row.event_id,eventName:row.event_name,name:row.full_name,document});
   if(normalized) entity.documents.add(normalized);
 }
 return [...entities.values()].map(entity=>({...entity,fingerprint:entityFingerprint(entity)}));
};
const serializeEntity=entity=>({id:entity.id,profileId:entity.profileId,name:entity.name,cardDocument:entity.cardDocument,
 registrationCount:entity.registrations.length,registrations:entity.registrations.slice(0,10)});
const group = (kind,key,entities,partial) => {
 const evidence=entities.map(entity=>({id:entity.id,fingerprint:entity.fingerprint})).sort((a,b)=>a.id.localeCompare(b.id));
 const truncated=entities.length>20||entities.some(entity=>entity.registrations.length>10);
 return {id:hash([kind,key]),kind,evidenceHash:hash([kind,key,evidence]),entities:entities.slice(0,20).map(serializeEntity),
  entityCount:entities.length,partial,truncated,canConfirmDistinct:kind==='possible_duplicate'&&!partial&&!truncated&&entities.every(entity=>entity.documents.size<=1)};
};
const buildIdentityReview = data => {
 const entities=buildEntities(data),groups=[],byDocument=new Map();
 for(const entity of entities) {
   if(entity.profileId&&entity.documents.size>1) groups.push(group('document_conflict',entity.id,[entity],data.partial));
   const documents=new Set([...entity.documents,normalizeDocument(entity.cardDocument)].filter(Boolean));
   for(const document of documents) {
     if(!byDocument.has(document)) byDocument.set(document,[]);
     byDocument.get(document).push(entity);
   }
 }
 for(const [document,candidates] of byDocument) if(candidates.length>1) groups.push(group('possible_duplicate',document,candidates,data.partial));
 return groups.sort((a,b)=>a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id));
};
module.exports={buildIdentityReview,buildEntities};
