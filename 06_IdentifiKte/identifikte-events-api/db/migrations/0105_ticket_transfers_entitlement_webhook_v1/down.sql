ALTER TABLE operational_events DROP COLUMN IF EXISTS outbound_webhook_eligible_at;

UPDATE plans
SET limits = limits - 'allows_ticket_transfers', updated_at = NOW()
WHERE limits ? 'allows_ticket_transfers';
