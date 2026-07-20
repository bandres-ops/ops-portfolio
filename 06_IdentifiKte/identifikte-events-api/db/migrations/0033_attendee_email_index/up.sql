-- Create a B-Tree index on email to optimize attendee history lookups
-- Justification: attendeeProfileController.js calls getHistory and exportData 
-- querying `WHERE r.email = $1`. The existing index `idx_registrations_base_event_id_email` 
-- is inefficient for this since it filters without `event_id`. The existing GIN index 
-- `idx_registrations_base_email_trgm` is inefficient for exact match equalities.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_registrations_base_email_exact 
ON registrations_base (email);
