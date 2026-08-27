CREATE TABLE IF NOT EXISTS organization_connector_installations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  connector_key VARCHAR(64) NOT NULL CHECK (connector_key ~ '^[a-z][a-z0-9._-]{1,63}$'),
  connector_version VARCHAR(32) NOT NULL,
  name VARCHAR(100) NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  status VARCHAR(32) NOT NULL CHECK (status IN ('PENDING_CONFIGURATION', 'CONNECTED', 'DEGRADED', 'ERROR', 'DISCONNECTED', 'DISABLED')),
  configuration JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(configuration) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  disabled_at TIMESTAMPTZ,
  last_health_check_at TIMESTAMPTZ,
  last_success_at TIMESTAMPTZ,
  last_error_at TIMESTAMPTZ,
  last_error_code VARCHAR(64),
  safe_summary VARCHAR(240),
  CONSTRAINT organization_connector_installations_disabled_check CHECK ((status = 'DISABLED') = (disabled_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_connector_installations_org ON organization_connector_installations (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_connector_installations_org_key ON organization_connector_installations (organization_id, connector_key);
CREATE INDEX IF NOT EXISTS idx_connector_installations_org_status ON organization_connector_installations (organization_id, status);
ALTER TABLE organization_connector_installations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_connector_installations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS organization_connector_installations_tenant_isolation ON organization_connector_installations;
CREATE POLICY organization_connector_installations_tenant_isolation ON organization_connector_installations
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

CREATE TABLE IF NOT EXISTS organization_integration_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  provider_name VARCHAR(120) NOT NULL CHECK (char_length(btrim(provider_name)) BETWEEN 1 AND 120),
  description VARCHAR(1000) NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 1000),
  status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'REVIEWED', 'PLANNED', 'DECLINED')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_integration_requests_org_created ON organization_integration_requests (organization_id, created_at DESC);
ALTER TABLE organization_integration_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_integration_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS organization_integration_requests_tenant_isolation ON organization_integration_requests;
CREATE POLICY organization_integration_requests_tenant_isolation ON organization_integration_requests
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
