const db=require('../../config/database');
const repository=require('../../repositories/cards/printHistoryRepository');
const effectiveStatus=(job,now=Date.now())=>job.status==='EXPIRED'||(job.status==='DRAFT'&&new Date(job.created_at).getTime()+3600000<=now)
 ||(job.expires_at&&new Date(job.expires_at).getTime()<=now)?'EXPIRED':job.status;
const presentJob=job=>({...job,effective_status:effectiveStatus(job),material_available:['READY','COMPLETED'].includes(effectiveStatus(job))});
const list=(organizationId,filters)=>db.withTenantTransaction(organizationId,async client=>{
 const result=await repository.list(client,organizationId,filters);
 return {...result,items:result.items.map(presentJob),page:filters.page,checkedAt:new Date().toISOString()};
});
const detail=(organizationId,jobId,documentPage)=>db.withTenantTransaction(organizationId,async client=>{
 const result=await repository.detail(client,organizationId,jobId,documentPage);
 return {...result,job:presentJob(result.job)};
});
module.exports={list,detail,effectiveStatus,presentJob};
