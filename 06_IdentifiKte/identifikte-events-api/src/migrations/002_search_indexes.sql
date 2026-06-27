-- Migration 002: Add GIN trigram indexes for fast ILIKE search on registrations
-- Requires pg_trgm extension (available by default in most PostgreSQL installations)

-- Enable trigram extension if not already enabled
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- GIN trigram indexes for ILIKE searches on registrations table
-- These replace sequential full-table scans with index scans, critical for large events
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_registrations_full_name_trgm
  ON registrations USING GIN (full_name gin_trgm_ops);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_registrations_email_trgm
  ON registrations USING GIN (email gin_trgm_ops);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_registrations_phone_trgm
  ON registrations USING GIN (phone gin_trgm_ops);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_registrations_qr_code_trgm
  ON registrations USING GIN (qr_code gin_trgm_ops);

-- Composite index for event-scoped queries (used in most admin queries)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_registrations_event_status
  ON registrations (event_id, payment_status);

-- Index for fast check-in lookups by QR code within an event (used in scanner)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_registrations_event_qr
  ON registrations (event_id, qr_code);

-- Partial index to speed up the "checked_in" dashboard counter
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_registrations_checked_in
  ON registrations (event_id) WHERE checked_in = true;
