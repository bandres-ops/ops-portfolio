-- Migration 0011: Add performance indexes based on PostgreSQL audit
-- Avoids sequential scans on ON DELETE CASCADE for registrations
CREATE INDEX IF NOT EXISTS idx_scans_registration_id ON scans(registration_id);

-- Optimizes audit log filtering by event and ordering by timestamp (desc)
-- Eliminates in-memory sorts for dashboard pagination
CREATE INDEX IF NOT EXISTS idx_audit_logs_event_timestamp ON audit_logs(event_id, timestamp DESC);
