const service=require('../services/audit/cardDataAuditService');
const handle=action=>async(req,res,next)=>{
 try{
  res.set({'Cache-Control':'private, no-store, no-cache, max-age=0',Pragma:'no-cache',Expires:'0'});res.vary('Authorization');
  res.json({success:true,data:await action(req)});
 }catch(error){next(error);}
};
module.exports={
 list:handle(req=>service.list(req.user.organizationId,req.params.profileId,req.query.page,req.user)),
 reveal:handle(req=>service.reveal(req.user.organizationId,req.params.profileId,req.params.changeId,req.user,req.body.purpose)),
};
