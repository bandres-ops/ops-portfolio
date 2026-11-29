const crypto=require('node:crypto');
const {AppError}=require('../../middleware/errorHandler');
const {normalizeDocument}=require('../identity/documentIdentity');
const buildPrintDocumentIndex=({items,hasBack,pdf,pageCount})=>{
 const stride=hasBack?2:1;
 if(!Buffer.isBuffer(pdf)||!pdf.length||items.length<1||items.length>25||pageCount!==items.length*stride){
  throw new AppError('El índice no coincide con las páginas generadas. No se entregó el PDF.',409,'CARD_PRINT_INDEX_MISMATCH');
 }
 return {pdfSha256:crypto.createHash('sha256').update(pdf).digest('hex'),byteSize:pdf.length,pageCount,hasBack,
  entries:items.map((item,index)=>({itemId:item.id,profileId:item.participant_profile_id,credentialId:item.credential_id,
   position:index+1,fullName:item.full_name,documentNumber:item.personal_data?.document_number||'',documentNormalized:normalizeDocument(item.personal_data?.document_number),cardNumber:String(item.card_number).padStart(6,'0'),
   dataRevision:item.card_data?._revision||'',frontPage:index*stride+1,backPage:hasBack?index*stride+2:null}))};
};
module.exports={buildPrintDocumentIndex};
