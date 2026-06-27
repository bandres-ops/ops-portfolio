-- Migration 0010: Add GIN trigram indexes for performant ILIKE search on registrations
-- Requires pg_trgm extension (available by default in most PostgreSQL installations).
-- These indexes replace sequential full-table scans that degrade performance on large event
-- registration tables (thousands of rows) when using the admin search feature.
-- Note: 'registrations' is a VIEW over 'registrations_base' (see migration 0008_soft_deletes),
-- so all indexes must be created on the base table directly.

-- Enable trigram extension if not already enabled
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- GIN trigram indexes for ILIKE searches on key text columns
CREATE INDEX IF NOT EXISTS idx_registrations_base_full_name_trgm
  ON registrations_base USING GIN (full_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_registrations_base_email_trgm
  ON registrations_base USING GIN (email gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_registrations_base_phone_trgm
  ON registrations_base USING GIN (phone gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_registrations_base_qr_code_trgm
  ON registrations_base USING GIN (qr_code gin_trgm_ops);

-- Composite index for event-scoped queries with payment status filter
CREATE INDEX IF NOT EXISTS idx_registrations_base_event_status
  ON registrations_base (event_id, payment_status);

-- Index for fast scanner QR lookups within an event
CREATE INDEX IF NOT EXISTS idx_registrations_base_event_qr
  ON registrations_base (event_id, qr_code);

-- Partial index for checked_in dashboard counter (active registrations only)
CREATE INDEX IF NOT EXISTS idx_registrations_base_checked_in
  ON registrations_base (event_id) WHERE checked_in = true AND deleted_at IS NULL;
