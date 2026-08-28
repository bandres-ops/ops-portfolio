CREATE TABLE IF NOT EXISTS post_event_report_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  workflow_id UUID NOT NULL REFERENCES post_event_report_workflows(id) ON DELETE RESTRICT,
  report_snapshot_id UUID NOT NULL REFERENCES post_event_report_snapshots(id) ON DELETE RESTRICT,
  artifact_id UUID,
  delivery_version INTEGER NOT NULL DEFAULT 1 CHECK (delivery_version > 0),
  status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
  recipient_count INTEGER NOT NULL DEFAULT 0,
  subject_snapshot VARCHAR(500) NOT NULL,
  template_version VARCHAR(80) NOT NULL,
  scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  provider_message_id VARCHAR(255),
  last_error_code VARCHAR(80),
  last_error_at TIMESTAMPTZ,
  created_by_type VARCHAR(32) NOT NULL DEFAULT 'SYSTEM',
  created_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  manual_resend_of_delivery_id UUID REFERENCES post_event_report_deliveries(id) ON DELETE RESTRICT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT post_event_report_delivery_status_check CHECK (status IN ('PENDING', 'SENDING', 'SENT', 'DELIVERED', 'RETRYING', 'FAILED', 'DEAD', 'CANCELLED', 'BLOCKED_NO_RECIPIENT')),
  CONSTRAINT post_event_report_delivery_initial_unique UNIQUE (workflow_id, report_snapshot_id, delivery_version)
);

CREATE TABLE IF NOT EXISTS post_event_report_delivery_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  delivery_id UUID NOT NULL REFERENCES post_event_report_deliveries(id) ON DELETE CASCADE,
  recipient_type VARCHAR(32) NOT NULL,
  source_reference_id UUID,
  email_snapshot VARCHAR(320) NOT NULL,
  display_name_snapshot VARCHAR(500),
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
  provider_status VARCHAR(80),
  provider_message_id VARCHAR(255),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_error_code VARCHAR(80),
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT post_event_report_delivery_recipient_status_check CHECK (status IN ('PENDING', 'SENDING', 'SENT', 'FAILED', 'DEAD')),
  CONSTRAINT post_event_report_delivery_recipient_unique UNIQUE (delivery_id, email_snapshot)
);

CREATE TABLE IF NOT EXISTS post_event_report_delivery_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  delivery_id UUID NOT NULL REFERENCES post_event_report_deliveries(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES post_event_report_delivery_recipients(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  status VARCHAR(24) NOT NULL,
  provider VARCHAR(40),
  provider_message_id VARCHAR(255),
  provider_safe_code VARCHAR(80),
  retry_after_at TIMESTAMPTZ,
  duration_ms INTEGER,
  safe_error_code VARCHAR(80),
  CONSTRAINT post_event_report_delivery_attempt_status_check CHECK (status IN ('SENDING', 'SENT', 'FAILED', 'DEAD')),
  CONSTRAINT post_event_report_delivery_attempt_unique UNIQUE (delivery_id, recipient_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS post_event_report_deliveries_due
  ON post_event_report_deliveries (status, next_attempt_at, created_at);
CREATE INDEX IF NOT EXISTS post_event_report_deliveries_event
  ON post_event_report_deliveries (organization_id, event_id, created_at DESC);
CREATE INDEX IF NOT EXISTS post_event_report_delivery_recipients_due
  ON post_event_report_delivery_recipients (delivery_id, status, next_attempt_at);
CREATE INDEX IF NOT EXISTS post_event_report_delivery_attempts_history
  ON post_event_report_delivery_attempts (organization_id, delivery_id, attempt_number);

ALTER TABLE post_event_report_workflows
  ADD COLUMN IF NOT EXISTS delivery_id UUID REFERENCES post_event_report_deliveries(id) ON DELETE RESTRICT;

ALTER TABLE post_event_report_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_event_report_deliveries FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS post_event_report_deliveries_tenant_isolation ON post_event_report_deliveries;
CREATE POLICY post_event_report_deliveries_tenant_isolation ON post_event_report_deliveries
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

ALTER TABLE post_event_report_delivery_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_event_report_delivery_recipients FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS post_event_report_delivery_recipients_tenant_isolation ON post_event_report_delivery_recipients;
CREATE POLICY post_event_report_delivery_recipients_tenant_isolation ON post_event_report_delivery_recipients
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

ALTER TABLE post_event_report_delivery_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_event_report_delivery_attempts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS post_event_report_delivery_attempts_tenant_isolation ON post_event_report_delivery_attempts;
CREATE POLICY post_event_report_delivery_attempts_tenant_isolation ON post_event_report_delivery_attempts
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

CREATE OR REPLACE FUNCTION touch_post_event_report_delivery_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS post_event_report_delivery_updated_at ON post_event_report_deliveries;
CREATE TRIGGER post_event_report_delivery_updated_at
  BEFORE UPDATE ON post_event_report_deliveries
  FOR EACH ROW EXECUTE FUNCTION touch_post_event_report_delivery_updated_at();
