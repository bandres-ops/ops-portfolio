const service = require('../services/pendingOperations/pendingOperationService');
const { AppError } = require('../middleware/errorHandler');
const scope = req => {
 if (req.user.role==='superadmin') return req.query.organizationId || null;
 if (req.query.organizationId) throw new AppError('No se permite cambiar la organización.',400,'INVALID_ORGANIZATION_OVERRIDE');
 return req.user.organizationId;
};
const handle = action => async (req,res,next) => {
 try { const data=await action(req,scope(req)); res.set('Cache-Control','private, no-store'); res.vary('Authorization'); res.json({ success:true,data }); }
 catch (error) { next(error); }
};
const list = handle((req,organizationId) => service.list(req.user,organizationId,req.query));
const assignees = handle((req,organizationId) => service.assignmentOptions(req.user,organizationId,req.params.type,req.params.id));
const update = handle((req,organizationId) => service.update(req.user,organizationId,req.params.type,req.params.id,req.body));
module.exports = { list,assignees,update };
