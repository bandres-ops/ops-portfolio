const service=require('../services/identity/identityReviewService');
const { correctRegistrationDocument }=require('../services/identity/correctRegistrationDocument');
const handle=action=>async(req,res,next)=>{
 try {res.set('Cache-Control','private, no-store');res.vary('Authorization');res.json({success:true,data:await action(req)});}
 catch(error){next(error);}
};
module.exports={
 list:handle(req=>service.list(req.user.organizationId,req.query)),
 confirm:handle(req=>service.confirmDistinct(req.user.organizationId,req.user,req.body)),
 correct:handle(req=>correctRegistrationDocument(req.user.organizationId,req.user,req.params.registrationId,req.body)),
};
