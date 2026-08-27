ALTER TABLE plans
  ALTER COLUMN limits SET DEFAULT '{}'::jsonb;

UPDATE plans SET limits = limits || '{"allows_outbound_webhooks": false}'::jsonb,
  updated_at = NOW()
WHERE plan_code = 'standard' OR LOWER(name) IN ('standard', 'starter');

UPDATE plans SET limits = limits || '{"allows_outbound_webhooks": false}'::jsonb,
  updated_at = NOW()
WHERE plan_code = 'pro' OR LOWER(name) IN ('pro', 'professional', 'legacy pro');

UPDATE plans SET limits = limits || '{"allows_outbound_webhooks": true}'::jsonb,
  updated_at = NOW()
WHERE plan_code = 'enterprise' OR LOWER(name) = 'enterprise';

CREATE TABLE IF NOT EXISTS webhook_endpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  url TEXT NOT NULL,
  secret_encrypted TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  disabled_at TIMESTAMPTZ,
  CONSTRAINT webhook_endpoints_name_check CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  CONSTRAINT webhook_endpoints_url_check CHECK (char_length(url) BETWEEN 1 AND 2048)
);

CREATE TABLE IF NOT EXISTS webhook_endpoint_events (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  webhook_endpoint_id UUID NOT NULL REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
  event_type VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (webhook_endpoint_id, event_type)
);

CREATE TABLE IF NOT EXISTS outbound_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_type VARCHAR(120) NOT NULL,
  payload_version VARCHAR(20) NOT NULL DEFAULT '1',
  payload JSONB NOT NULL,
  occurrence_key VARCHAR(255) NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, occurrence_key)
);

CREATE INDEX IF NOT EXISTS idx_webhook_endpoints_org_enabled
  ON webhook_endpoints (organization_id, enabled, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_webhook_endpoint_events_org_type
  ON webhook_endpoint_events (organization_id, event_type);
CREATE INDEX IF NOT EXISTS idx_outbound_webhook_events_org_type
  ON outbound_webhook_events (organization_id, event_type, occurred_at DESC);

ALTER TABLE webhook_endpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_endpoints FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS webhook_endpoints_tenant_isolation ON webhook_endpoints;
CREATE POLICY webhook_endpoints_tenant_isolation ON webhook_endpoints
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

ALTER TABLE webhook_endpoint_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_endpoint_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS webhook_endpoint_events_tenant_isolation ON webhook_endpoint_events;
CREATE POLICY webhook_endpoint_events_tenant_isolation ON webhook_endpoint_events
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

ALTER TABLE outbound_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE outbound_webhook_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS outbound_webhook_events_tenant_isolation ON outbound_webhook_events;
CREATE POLICY outbound_webhook_events_tenant_isolation ON outbound_webhook_events
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
