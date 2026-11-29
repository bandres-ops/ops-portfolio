const load = async (client,organizationId) => {
 const profiles=(await client.query(`SELECT id,full_name,jsonb_build_object('document_number',card_data->'document_number') AS card_data
   FROM organization_participant_profiles WHERE organization_id=$1 ORDER BY id LIMIT 10001`,[organizationId])).rows;
 const registrations=(await client.query(`SELECT r.id,r.participant_profile_id,r.event_id,r.full_name,
   jsonb_build_object('document_number',r.additional_data->'document_number','dni',r.additional_data->'dni','dni_participante',r.additional_data->'dni_participante') AS additional_data,e.name AS event_name
   FROM registrations r JOIN events e ON e.id=r.event_id AND e.organization_id=r.organization_id
   WHERE r.organization_id=$1 AND r.deleted_at IS NULL ORDER BY r.id LIMIT 10001`,[organizationId])).rows;
 return { profiles:profiles.slice(0,10000),registrations:registrations.slice(0,10000),partial:profiles.length>10000||registrations.length>10000 };
};
const decisions = async (client,organizationId,hashes) => (await client.query(
 `SELECT evidence_hash,reviewed_by,reviewed_at FROM participant_identity_reviews WHERE organization_id=$1 AND evidence_hash=ANY($2::text[])`,[organizationId,hashes])).rows;
const saveReview = (client,organizationId,actorId,input) => client.query(
 `INSERT INTO participant_identity_reviews(organization_id,evidence_hash,reviewed_by,reason)
 VALUES($1,$2,$3,$4) ON CONFLICT(organization_id,evidence_hash) DO NOTHING`,[organizationId,input.evidenceHash,actorId,input.reason]);
module.exports = { load,decisions,saveReview };
