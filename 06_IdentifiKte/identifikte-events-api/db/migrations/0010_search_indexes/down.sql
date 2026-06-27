-- Rollback: Remove GIN trigram indexes added in 0010_search_indexes

DROP INDEX IF EXISTS idx_registrations_base_full_name_trgm;
DROP INDEX IF EXISTS idx_registrations_base_email_trgm;
DROP INDEX IF EXISTS idx_registrations_base_phone_trgm;
DROP INDEX IF EXISTS idx_registrations_base_qr_code_trgm;
DROP INDEX IF EXISTS idx_registrations_base_event_status;
DROP INDEX IF EXISTS idx_registrations_base_event_qr;
DROP INDEX IF EXISTS idx_registrations_base_checked_in;
