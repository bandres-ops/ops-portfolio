const { z } = require('zod');
const { CURRENCIES } = require('../services/finance/commissionMoney');
const organizationQuery = z.object({ organizationId: z.string().uuid(), page: z.coerce.number().int().min(1).max(10000).default(1) }).strict();
const ownQuery = z.object({ page: z.coerce.number().int().min(1).max(10000).default(1) }).strict();
const params = z.object({ id: z.string().uuid() }).strict();
const body = z.object({
  organizationId: z.string().uuid(), currency: z.enum(CURRENCIES), amount: z.string().trim().max(20),
  method: z.enum(['bank_transfer', 'cash']), reference: z.string().trim().min(1).max(120),
  paidAt: z.string().datetime({ offset: true }), note: z.string().trim().max(1000).default(''),
  idempotencyKey: z.string().uuid(),
}).strict();
const decision = z.object({ organizationId: z.string().uuid(), reason: z.string().trim().max(1000).optional(),
  allowCredit: z.boolean().default(false) }).strict();
module.exports = { organizationQuery, ownQuery, params, body, decision };
