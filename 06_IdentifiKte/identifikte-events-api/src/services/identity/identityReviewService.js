const db=require('../../config/database');
const repository=require('../../repositories/identityReviewRepository');
const { buildIdentityReview }=require('./buildIdentityReview');
const { AppError }=require('../../middleware/errorHandler');
const list = (organizationId,filters) => db.withTenantTransaction(organizationId,async client=>{
 const data=await repository.load(client,organizationId),groups=buildIdentityReview(data);
 const decisions=await repository.decisions(client,organizationId,groups.map(group=>group.evidenceHash));
 const reviewed=new Map(decisions.map(row=>[row.evidence_hash,row.reviewed_at]));
 const annotated=groups.map(group=>({...group,reviewedAt:group.kind==='possible_duplicate'?reviewed.get(group.evidenceHash)||null:null}));
 const selected=annotated.filter(group=>(!filters.kind||group.kind===filters.kind)&&(filters.includeReviewed||!group.reviewedAt));
 return {items:selected.slice((filters.page-1)*25,filters.page*25),total:selected.length,page:filters.page,
  partial:data.partial,checkedAt:new Date().toISOString(),reviewedCount:annotated.filter(group=>group.reviewedAt).length};
});
const confirmDistinct = (organizationId,actor,input) => db.withTenantTransaction(organizationId,async client=>{
 const data=await repository.load(client,organizationId);
 const group=buildIdentityReview(data).find(group=>group.evidenceHash===input.evidenceHash);
 if(!group||!group.canConfirmDistinct) throw new AppError('Los datos cambiaron o la revisión es incompleta. Actualizá la lista y revisá el caso completo.',409,'IDENTITY_REVIEW_CHANGED');
 await repository.saveReview(client,organizationId,actor.id,input);
 return {reviewed:true};
});
module.exports={list,confirmDistinct};
