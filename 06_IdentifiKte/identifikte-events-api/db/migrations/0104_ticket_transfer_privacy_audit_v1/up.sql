ALTER TABLE registrations_base
  ADD COLUMN IF NOT EXISTS transfer_data_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS holder_profile_status VARCHAR(30) NOT NULL DEFAULT 'complete';

ALTER TABLE registrations_base
  ADD CONSTRAINT registrations_holder_profile_status_check
  CHECK (holder_profile_status IN ('complete', 'needs_completion'));

CREATE INDEX IF NOT EXISTS idx_ticket_transfers_event_created
  ON ticket_transfers (event_id, created_at DESC);
