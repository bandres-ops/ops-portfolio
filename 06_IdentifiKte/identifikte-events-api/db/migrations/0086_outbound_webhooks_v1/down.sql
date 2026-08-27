DROP TABLE IF EXISTS outbound_webhook_events;
DROP TABLE IF EXISTS webhook_endpoint_events;
DROP TABLE IF EXISTS webhook_endpoints;

UPDATE plans
SET limits = limits - 'allows_outbound_webhooks', updated_at = NOW()
WHERE limits ? 'allows_outbound_webhooks';
