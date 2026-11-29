const {AppError}=require('../../middleware/errorHandler');
const savePrintDocument=async(client,organizationId,jobId,actorId,index)=>{
 const job=(await client.query('SELECT id,status,expires_at FROM card_print_jobs WHERE id=$1 AND organization_id=$2 FOR UPDATE',[jobId,organizationId])).rows[0];
 if(!job)throw new AppError('Lote no encontrado.',404,'CARD_PRINT_JOB_NOT_FOUND');
 if(!['READY','COMPLETED'].includes(job.status)||!job.expires_at||new Date(job.expires_at).getTime()<=Date.now()){
  throw new AppError('El material temporal venció o ya no está disponible para descargar.',410,'CARD_PRINT_JOB_EXPIRED');
 }
 const result=await client.query(`INSERT INTO card_print_documents(organization_id,job_id,sequence,pdf_sha256,byte_size,page_count,has_back,generated_by)
  SELECT $1,$2,COALESCE(MAX(sequence),0)+1,$3,$4,$5,$6,$7 FROM card_print_documents WHERE organization_id=$1 AND job_id=$2
  RETURNING id,sequence,pdf_sha256,page_count,generated_at`,[organizationId,jobId,index.pdfSha256,index.byteSize,index.pageCount,index.hasBack,actorId]);
 const document=result.rows[0];
 for(const entry of index.entries)await client.query(`INSERT INTO card_print_document_entries
  (document_id,organization_id,item_id,participant_profile_id,credential_id,position,full_name,document_number,card_number,data_revision,front_page,back_page,document_normalized)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,[document.id,organizationId,entry.itemId,entry.profileId,entry.credentialId,entry.position,
  entry.fullName,entry.documentNumber,entry.cardNumber,entry.dataRevision,entry.frontPage,entry.backPage,entry.documentNormalized]);
 return document;
};
module.exports={savePrintDocument};
