const {AppError}=require('../middleware/errorHandler');
const {FIELDS}=require('../services/audit/cardDataAuditChanges');
const assertProfile=async(client,organizationId,profileId)=>{
 const result=await client.query('SELECT id FROM organization_participant_profiles WHERE id=$1 AND organization_id=$2',[profileId,organizationId]);
 if(!result.rows[0])throw new AppError('Participante no encontrado.',404,'PARTICIPANT_PROFILE_NOT_FOUND');
};
const insert=(client,{id,organizationId,profileId,actor,fields,encrypted})=>client.query(
 `INSERT INTO participant_card_data_audits(id,organization_id,participant_profile_id,actor_id,actor_role,fields,encrypted_changes)
 VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)`,[id,organizationId,profileId,actor.id,actor.role,JSON.stringify(fields),encrypted]);
const list=async(client,organizationId,profileId,page)=>{
 await assertProfile(client,organizationId,profileId);
 const result=(await client.query(`WITH entries AS (
  SELECT a.id,a.actor_id,a.actor_role,u.full_name AS actor_name,a.fields,a.occurred_at,TRUE AS values_available
   FROM participant_card_data_audits a LEFT JOIN users u ON u.id=a.actor_id
   WHERE a.organization_id=$1 AND a.participant_profile_id=$2
  UNION ALL
  SELECT a.id,a.user_id,a.role,u.full_name,a.details->'fields',a.timestamp,FALSE
   FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id
   WHERE a.organization_id=$1 AND a.entity='participant_profile' AND a.entity_id=$2 AND a.action='participant.card_data_updated'
    AND a.details->>'private_change_id' IS NULL
 ), page AS (SELECT * FROM entries ORDER BY occurred_at DESC,id DESC LIMIT 20 OFFSET $3)
 SELECT (SELECT COUNT(*)::int FROM entries) AS total,COALESCE((SELECT jsonb_agg(row_to_json(page)) FROM page),'[]'::jsonb) AS items`,
 [organizationId,profileId,(page-1)*20])).rows[0];
 return {...result,items:result.items.map(row=>({...row,fields:Array.isArray(row.fields)?row.fields.filter(field=>FIELDS.includes(field)):[]})),page};
};
const find=async(client,organizationId,profileId,id)=>{
 const row=(await client.query(`SELECT id,organization_id,participant_profile_id,encrypted_changes,fields
 FROM participant_card_data_audits WHERE id=$1 AND organization_id=$2 AND participant_profile_id=$3`,[id,organizationId,profileId])).rows[0];
 if(!row)throw new AppError('Detalle de corrección no encontrado.',404,'CARD_DATA_AUDIT_NOT_FOUND');
 return row;
};
const recordAccess=(client,organizationId,id,actorId,purpose)=>client.query(
 `INSERT INTO participant_card_data_audit_access(organization_id,change_id,actor_id,purpose) VALUES($1,$2,$3,$4)`,
 [organizationId,id,actorId,purpose]);
module.exports={insert,list,find,recordAccess};
