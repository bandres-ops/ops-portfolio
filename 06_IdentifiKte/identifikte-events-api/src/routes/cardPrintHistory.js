const express=require('express'),{z}=require('zod');
const {requireRole}=require('../middleware/auth');
const {validateRequest}=require('../middleware/validateRequest');
const controller=require('../controllers/cardPrintHistoryController');
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value=>!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value,'Fecha no válida');
const listQuery=z.object({search:z.string().trim().max(160).default(''),profileId:z.string().uuid().optional(),page:z.coerce.number().int().min(1).max(100000).default(1),
 status:z.enum(['DRAFT','PREPARING','READY','COMPLETED','FAILED','EXPIRED']).optional(),from:date.optional(),to:date.optional()}).strict().refine(value=>!value.from||!value.to||value.from<=value.to,'El inicio debe ser anterior al fin');
const router=express.Router();
router.use(requireRole('owner','admin'));
router.get('/',validateRequest({query:listQuery}),controller.list);
router.get('/:jobId',validateRequest({params:z.object({jobId:z.string().uuid()}),query:z.object({documentPage:z.coerce.number().int().min(1).max(100000).default(1)}).strict()}),controller.detail);
module.exports=router;
module.exports.listQuery=listQuery;
