const { z } = require('zod');

const preflightBody = z.object({
  profileIds: z.array(z.string().uuid()).min(1).max(25).refine((ids) => new Set(ids).size === ids.length),
  templateId: z.string().uuid(),
  templateVersionId: z.string().uuid(),
}).strict();
const createBody = preflightBody.extend({
  idempotencyKey: z.string().uuid(),
  confirmReplacements: z.boolean().default(false),
});
const jobParams = z.object({ jobId: z.string().uuid() }).strict();

module.exports = { preflightBody, createBody, jobParams };
