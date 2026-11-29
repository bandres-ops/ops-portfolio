const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');
const repository = require('../../repositories/pendingOperations/pendingOperationRepository');
const { presentOperation } = require('./operationPresentation');
const inScope = (actor, organizationId, callback) => {
 if (!actor?.id || !['admin','owner','superadmin'].includes(actor.role)) throw new AppError('Acceso administrativo requerido.',403,'FORBIDDEN');
 if (actor.role==='superadmin') return db.withGlobalTransaction({ actor,reason:'pending-operations-inbox' },callback);
 if (!actor.organizationId || organizationId!==actor.organizationId) throw new AppError('Organización no autorizada.',403,'FORBIDDEN');
 return db.withTenantTransaction(organizationId,callback);
};
const list = (actor, organizationId, filters) => inScope(actor,organizationId,async client => {
 const result = await repository.list(client,organizationId,actor.id,filters);
 return { items:result.items.map(row => presentOperation(row,actor.role==='superadmin')),total:result.total,page:filters.page,limit:filters.limit,checkedAt:new Date().toISOString() };
});
const assignmentOptions = (actor,organizationId,type,id) => inScope(actor,organizationId,async client => {
 const row = await repository.find(client,organizationId,actor.id,type,id);
 if (!row) throw new AppError('La operación ya no está pendiente o no está disponible.',404,'OPERATION_NOT_PENDING');
 return { items:await repository.assignees(client,row.organization_id,actor.role==='superadmin') };
});
const update = (actor,organizationId,type,id,input) => inScope(actor,organizationId,async client => {
 const row = await repository.find(client,organizationId,actor.id,type,id);
 if (!row) throw new AppError('La operación ya no está pendiente o no está disponible.',409,'OPERATION_NOT_PENDING');
 if (type==='notification') throw new AppError('Las notificaciones personales conservan su destinatario.',400,'FIXED_NOTIFICATION_RECIPIENT');
 if (input.assignedTo) {
   const eligible = await repository.assignees(client,row.organization_id,actor.role==='superadmin');
   if (!eligible.some(user => user.id===input.assignedTo)) throw new AppError('El responsable no está activo o no pertenece al ámbito permitido.',400,'INVALID_OPERATION_ASSIGNEE');
 }
 const saved = await repository.save(client,row,actor.id,input);
 if (!saved) throw new AppError('Otra persona actualizó la operación. Actualizá la bandeja antes de guardar.',409,'OPERATION_VERSION_CONFLICT');
 await repository.history(client,row,actor.id,{ ...input,version:saved.version });
 return { version:saved.version };
});
module.exports = { list,assignmentOptions,update,inScope };
