DROP INDEX IF EXISTS idx_internal_notifications_staff_unread;
DROP INDEX IF EXISTS uq_internal_notifications_idempotency;
ALTER TABLE incidents DROP COLUMN IF EXISTS assignment_version;
ALTER TABLE internal_notifications
  DROP COLUMN IF EXISTS idempotency_key,
  DROP COLUMN IF EXISTS entity_id,
  DROP COLUMN IF EXISTS entity_type,
  DROP COLUMN IF EXISTS type;
