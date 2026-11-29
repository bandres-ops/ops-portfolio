const service=require('../services/cards/printHistoryService');
const {AppError}=require('../middleware/errorHandler');
const handle=action=>async(req,res,next)=>{
 try{res.set('Cache-Control','private, no-store');res.vary('Authorization');
  if(!req.user.organizationId)throw new AppError('Organización requerida.',403,'ORGANIZATION_CONTEXT_REQUIRED');
  res.json({success:true,data:await action(req)});
 }catch(error){next(error);}
};
module.exports={
 list:handle(req=>service.list(req.user.organizationId,req.query)),
 detail:handle(req=>service.detail(req.user.organizationId,req.params.jobId,req.query.documentPage)),
};
