ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS email_settings JSONB DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS email_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  to_email VARCHAR(255) NOT NULL,
  subject VARCHAR(255),
  provider VARCHAR(50),
  status VARCHAR(50) NOT NULL DEFAULT 'pending',
  provider_message_id VARCHAR(255),
  error_message TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_logs_organization_id ON email_logs(organization_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_created_at ON email_logs(created_at DESC);

-- RLS for email_logs
ALTER TABLE email_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_email_logs ON email_logs
  USING (
    current_setting('app.is_superadmin', TRUE) = '1' 
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );
