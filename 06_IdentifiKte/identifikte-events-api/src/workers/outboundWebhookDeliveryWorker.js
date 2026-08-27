const { logger } = require('../config/logger');
const { runDeliveryWorker } = require('../services/outboundWebhookDeliveryService');

const run = async () => {
  const organizationId = process.argv[2] || process.env.WEBHOOK_WORKER_ORGANIZATION_ID;
  if (!organizationId) throw new Error('Provide WEBHOOK_WORKER_ORGANIZATION_ID or an organization id argument');
  const processed = await runDeliveryWorker({ organizationId });
  logger.info({ organizationId, processed }, 'Outbound webhook worker pass completed');
};

if (require.main === module) run().catch((error) => { logger.error({ err: error }, 'Outbound webhook worker failed'); process.exitCode = 1; });

module.exports = { run };
