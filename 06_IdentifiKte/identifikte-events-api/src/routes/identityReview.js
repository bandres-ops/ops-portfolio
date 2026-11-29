const express=require('express'),{z}=require('zod');
const {requireRole}=require('../middleware/auth');
const {validateRequest}=require('../middleware/validateRequest');
const {AppError}=require('../middleware/errorHandler');
const controller=require('../controllers/identityReviewController');
const router=express.Router();
router.use(requireRole('owner','admin'));
router.use((req,res,next)=>{
 res.set('Cache-Control','private, no-store');res.vary('Authorization');
 if(!req.user.organizationId)return next(new AppError('Organización requerida.',403,'ORGANIZATION_CONTEXT_REQUIRED'));
 next();
});
const reason=z.string().trim().min(10).max(1000);
router.get('/',validateRequest({query:z.object({page:z.coerce.number().int().min(1).max(10000).default(1),kind:z.enum(['document_conflict','possible_duplicate']).optional(),includeReviewed:z.enum(['true','false']).default('false').transform(value=>value==='true')}).strict()}),controller.list);
router.post('/distinct-people',validateRequest({body:z.object({evidenceHash:z.string().regex(/^[a-f0-9]{64}$/),reason}).strict()}),controller.confirm);
router.patch('/registrations/:registrationId/document',validateRequest({params:z.object({registrationId:z.string().uuid()}),body:z.object({expectedDocument:z.string().max(40),document:z.string().trim().min(1).max(40).regex(/^[\p{L}\p{N} .-]+$/u).refine(value=>/[\p{L}\p{N}]/u.test(value),'Ingresá un documento válido'),reason}).strict()}),controller.correct);
module.exports=router;
