const {listSql,entriesSql}=require('./printHistoryQueries');
const {AppError}=require('../../middleware/errorHandler');
const {normalizeDocument}=require('../../services/identity/documentIdentity');
const escaped=value=>value.replace(/[\\%_]/g,'\\$&');
const list=async(client,organizationId,filters)=>(await client.query(listSql,[organizationId,filters.search,'%'+escaped(filters.search)+'%',
 filters.status||null,filters.from||null,filters.to||null,25,(filters.page-1)*25,normalizeDocument(filters.search)?'%'+escaped(normalizeDocument(filters.search))+'%':null,filters.profileId||null])).rows[0];
const detail=async(client,organizationId,jobId,documentPage)=>{
 const job=(await client.query(`SELECT j.id,j.status,j.created_at,j.expires_at,j.completed_at,j.failure_code,j.template_id,j.template_version_id,
  t.name AS template_name,u.full_name AS actor_name,v.width_mm,v.height_mm,v.orientation,v.version_number,
  (SELECT COUNT(*)::int FROM card_print_documents d WHERE d.organization_id=j.organization_id AND d.job_id=j.id) AS document_count
  FROM card_print_jobs j JOIN card_templates t ON t.id=j.template_id AND t.organization_id=j.organization_id
  JOIN card_template_versions v ON v.id=j.template_version_id AND v.organization_id=j.organization_id AND v.template_id=j.template_id
  JOIN users u ON u.id=j.actor_id WHERE j.id=$1 AND j.organization_id=$2`,[jobId,organizationId])).rows[0];
 if(!job)throw new AppError('Lote no encontrado en esta organización.',404,'CARD_PRINT_JOB_NOT_FOUND');
 const participants=(await client.query(`SELECT i.id AS item_id,i.participant_profile_id,p.full_name,i.operation,i.status,i.error_code,
  c.card_number,c.operational_status,c.delivered_at
  FROM card_print_job_items i JOIN organization_participant_profiles p ON p.id=i.participant_profile_id AND p.organization_id=i.organization_id
  LEFT JOIN participant_cards c ON c.id=i.participant_card_id AND c.organization_id=i.organization_id
  WHERE i.job_id=$1 AND i.organization_id=$2 ORDER BY i.created_at,i.id`,[jobId,organizationId])).rows;
 const documents=(await client.query(`SELECT id,sequence,pdf_sha256,byte_size,page_count,has_back,generated_at
  FROM card_print_documents WHERE job_id=$1 AND organization_id=$2 ORDER BY sequence DESC LIMIT 10 OFFSET $3`,[jobId,organizationId,(documentPage-1)*10])).rows;
 const entries=documents.length?(await client.query(entriesSql,[organizationId,documents.map(document=>document.id)])).rows:[];
 const expiration=(await client.query('SELECT action,occurred_at FROM card_print_job_history WHERE job_id=$1 AND organization_id=$2 ORDER BY occurred_at DESC LIMIT 20',[jobId,organizationId])).rows;
 return {job,participants,documents:documents.map(document=>({...document,entries:entries.filter(entry=>entry.document_id===document.id)})),expiration,documentPage};
};
module.exports={list,detail,escaped};
