CREATE TABLE marketing_demo_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_key UUID NOT NULL UNIQUE,
  contact_name VARCHAR(120) NOT NULL,
  contact_email VARCHAR(254) NOT NULL,
  organization_name VARCHAR(160) NOT NULL,
  event_type VARCHAR(40) NOT NULL,
  audience_size VARCHAR(40) NOT NULL,
  plan_interest VARCHAR(24) NOT NULL,
  event_timing VARCHAR(40),
  message TEXT,
  consented_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notification_status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (notification_status IN ('pending', 'sent', 'failed')),
  notification_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX marketing_demo_requests_created_idx
  ON marketing_demo_requests (created_at DESC);
CREATE INDEX marketing_demo_requests_notification_idx
  ON marketing_demo_requests (notification_status, created_at)
  WHERE notification_status <> 'sent';

ALTER TABLE marketing_demo_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketing_demo_requests FORCE ROW LEVEL SECURITY;

-- Public visitors may submit, but cannot read or modify any stored contact data.
CREATE POLICY marketing_demo_public_insert ON marketing_demo_requests
  FOR INSERT WITH CHECK (
    current_setting('app.current_org_id', TRUE) = ''
    AND current_setting('app.is_superadmin', TRUE) = '0'
  );

CREATE POLICY marketing_demo_global_access ON marketing_demo_requests
  FOR ALL USING (current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1');
