const db=require('../../config/database');
const { AppError }=require('../../middleware/errorHandler');
const { documentFrom,normalizeDocument }=require('./documentIdentity');
const correctRegistrationDocument = (organizationId,actor,registrationId,input) => db.withTenantTransaction(organizationId,async client=>{
 const row=(await client.query(`SELECT id,participant_profile_id,additional_data FROM registrations_base
  WHERE id=$1 AND organization_id=$2 AND deleted_at IS NULL FOR UPDATE`,[registrationId,organizationId])).rows[0];
 if(!row) throw new AppError('Inscripción no encontrada.',404,'REGISTRATION_NOT_FOUND');
 const previous=documentFrom(row);
 if(previous!==input.expectedDocument) throw new AppError('El documento cambió. Actualizá la revisión antes de corregirlo.',409,'IDENTITY_DOCUMENT_CHANGED');
 if(normalizeDocument(previous)===normalizeDocument(input.document)) return {updated:false};
 if(row.participant_profile_id) await client.query('SELECT id FROM organization_participant_profiles WHERE id=$1 AND organization_id=$2 FOR UPDATE',[row.participant_profile_id,organizationId]);
 await client.query(`INSERT INTO registration_document_corrections(organization_id,registration_id,actor_id,previous_value,new_value,reason)
  VALUES($1,$2,$3,$4,$5,$6)`,[organizationId,registrationId,actor.id,previous,input.document,input.reason]);
 await client.query(`UPDATE registrations_base SET additional_data=jsonb_set(COALESCE(additional_data,'{}'::jsonb),'{document_number}',$3::jsonb,true),updated_at=NOW()
  WHERE id=$1 AND organization_id=$2`,[registrationId,organizationId,JSON.stringify(input.document)]);
 if(row.participant_profile_id) await client.query(`UPDATE organization_participant_profiles SET card_data=COALESCE(card_data,'{}'::jsonb)||jsonb_build_object('_revision',gen_random_uuid()::text),updated_at=NOW()
  WHERE id=$1 AND organization_id=$2`,[row.participant_profile_id,organizationId]);
 return {updated:true};
});
module.exports={correctRegistrationDocument};
