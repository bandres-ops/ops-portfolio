DROP POLICY IF EXISTS ticket_transfers_tenant_isolation ON ticket_transfers;
ALTER TABLE ticket_transfers DISABLE ROW LEVEL SECURITY;
DROP INDEX IF EXISTS idx_ticket_transfers_org_event;
DROP INDEX IF EXISTS uq_ticket_transfers_one_pending_ticket;
DROP INDEX IF EXISTS idx_ticket_transfers_ticket_status_expiry;
ALTER TABLE ticket_transfers DROP COLUMN IF EXISTS organization_id, DROP COLUMN IF EXISTS event_id, DROP COLUMN IF EXISTS expires_at;
ALTER TABLE registrations_base DROP CONSTRAINT IF EXISTS registrations_qr_generation_positive;
ALTER TABLE registrations_base DROP COLUMN IF EXISTS qr_generation;
