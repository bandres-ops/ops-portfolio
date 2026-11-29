const {savePrintDocument}=require('../../repositories/cards/printDocumentRepository');
const {recordAuditLog}=require('../auditLogger');
// The use case supplies its transaction: index, audit and download markers commit together.
const recordPrintDocumentDownload=async({client,organizationId,jobId,actor,index,items})=>{
 const document=await savePrintDocument(client,organizationId,jobId,actor.id,index);
 for(const action of ['card_print_job.pdf_generated','card_print_job.downloaded'])await recordAuditLog({
  client,organizationId,userId:actor.id,role:actor.role,action,entity:'card_print_job',entityId:jobId,
  details:{cards:items.length,pages:index.pageCount,print_document_id:document.id},
 });
 for(const item of items)await client.query(`INSERT INTO participant_card_history(card_id,organization_id,action,actor_id,metadata)
  SELECT c.id,c.organization_id,'PRINTED',$3,$4::jsonb FROM participant_cards c
  JOIN participant_credentials pc ON pc.id=$5 AND pc.organization_id=c.organization_id
   AND pc.participant_profile_id=c.participant_profile_id AND pc.status='active'
  WHERE c.id=$1 AND c.organization_id=$2 AND NOT EXISTS (
   SELECT 1 FROM participant_card_history h WHERE h.card_id=c.id AND h.organization_id=c.organization_id
    AND h.metadata->>'stage'='PDF_DOWNLOADED' AND h.metadata->>'credential_id'=$5::text
    AND COALESCE(h.metadata->>'data_revision','')=COALESCE($4::jsonb->>'data_revision',''))`,
  [item.participant_card_id,organizationId,actor.id,JSON.stringify({stage:'PDF_DOWNLOADED',credential_id:item.credential_id,job_id:jobId,data_revision:item.card_data?._revision||''}),item.credential_id]);
 return document;
};
module.exports={recordPrintDocumentDownload};
