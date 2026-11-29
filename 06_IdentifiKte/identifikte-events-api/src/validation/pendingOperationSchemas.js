const { z } = require('zod');
const types = ['financial_case','reconciliation','invoice','saas_payment','commission_payment','email','webhook','connector','automation','notification','alert','report_workflow','report_delivery'];
const priority = z.enum(['low','normal','high','urgent']);
const query = z.object({ organizationId:z.string().uuid().optional(),eventId:z.string().uuid().optional(),
 type:z.enum(types).optional(),priority:priority.optional(),assignee:z.enum(['me','unassigned']).optional(),
 page:z.coerce.number().int().min(1).max(100000).default(1),limit:z.coerce.number().int().min(1).max(100).default(25) }).strict();
const params = z.object({ type:z.enum(types),id:z.string().uuid() });
const body = z.object({ assignedTo:z.string().uuid().nullable(),priority,version:z.number().int().min(0).max(2147483646) }).strict();
module.exports = { query,params,body,types };
