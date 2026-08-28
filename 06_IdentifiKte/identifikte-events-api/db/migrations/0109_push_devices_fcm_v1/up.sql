CREATE TABLE IF NOT EXISTS push_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider VARCHAR(30) NOT NULL DEFAULT 'FCM',
  platform VARCHAR(30) NOT NULL,
  token TEXT NOT NULL,
  app_version VARCHAR(80),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT push_devices_provider_platform_check CHECK (provider = 'FCM' AND platform = 'ANDROID')
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_push_devices_provider_token
  ON push_devices (provider, token);
CREATE INDEX IF NOT EXISTS idx_push_devices_user_active
  ON push_devices (organization_id, user_id, enabled, revoked_at);

ALTER TABLE push_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_devices FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS push_devices_tenant_isolation ON push_devices;
CREATE POLICY push_devices_tenant_isolation ON push_devices
  USING (organization_id::text = current_setting('app.current_org_id', true));

