BEGIN;

ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS role VARCHAR(50),
  ADD COLUMN IF NOT EXISTS entity VARCHAR(100),
  ADD COLUMN IF NOT EXISTS entity_id UUID,
  ADD COLUMN IF NOT EXISTS ip INET,
  ADD COLUMN IF NOT EXISTS user_agent TEXT,
  ADD COLUMN IF NOT EXISTS details JSONB;

UPDATE audit_logs a
SET
  role = COALESCE(a.role, u.role),
  entity = COALESCE(a.entity, a.resource_type),
  entity_id = COALESCE(a.entity_id, a.resource_id),
  details = COALESCE(a.details, a.change_data)
FROM users u
WHERE u.id = a.user_id;

ALTER TABLE audit_logs
  ALTER COLUMN role SET NOT NULL,
  ALTER COLUMN entity SET NOT NULL,
  ALTER COLUMN details SET DEFAULT '{}'::jsonb,
  ALTER COLUMN details SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp
  ON audit_logs (timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id
  ON audit_logs (user_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action
  ON audit_logs (action, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
  ON audit_logs (entity, entity_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_event_id
  ON audit_logs (event_id, timestamp DESC);

COMMIT;
