ALTER TABLE internal_notifications
  ADD COLUMN IF NOT EXISTS type VARCHAR(80) NOT NULL DEFAULT 'INTERNAL',
  ADD COLUMN IF NOT EXISTS entity_type VARCHAR(80),
  ADD COLUMN IF NOT EXISTS entity_id UUID,
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(255);

ALTER TABLE incidents
  ADD COLUMN IF NOT EXISTS assignment_version INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS uq_internal_notifications_idempotency
  ON internal_notifications (organization_id, idempotency_key);
CREATE INDEX IF NOT EXISTS idx_internal_notifications_staff_unread
  ON internal_notifications (organization_id, recipient_staff_id, read_at, created_at DESC);
