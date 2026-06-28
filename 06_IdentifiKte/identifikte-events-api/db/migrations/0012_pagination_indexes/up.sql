-- Migration 0012: Add composite index for dashboard pagination
-- Eliminates in-memory sorting for the most common query: 
-- SELECT * FROM registrations_base WHERE event_id = ? ORDER BY created_at DESC LIMIT ?
CREATE INDEX IF NOT EXISTS idx_registrations_base_event_created_at ON registrations_base(event_id, created_at DESC);
