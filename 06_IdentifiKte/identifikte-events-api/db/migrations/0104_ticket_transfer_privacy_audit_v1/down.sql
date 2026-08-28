DROP INDEX IF EXISTS idx_ticket_transfers_event_created;
ALTER TABLE registrations_base DROP CONSTRAINT IF EXISTS registrations_holder_profile_status_check;
ALTER TABLE registrations_base DROP COLUMN IF EXISTS holder_profile_status, DROP COLUMN IF EXISTS transfer_data_history;
