const { z } = require('zod');
const params = z.object({ eventId: z.string().uuid() }).strict();
const code = z.string().trim().min(1).max(255);
const lookupValidation = { params, body: z.object({ code }).strict() };
const deliverValidation = { params, body: z.object({ code, cardCode: code }).strict() };
module.exports = { lookupValidation, deliverValidation };
