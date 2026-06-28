-- Revert Migration 0012
DROP INDEX IF EXISTS idx_registrations_base_event_created_at;
