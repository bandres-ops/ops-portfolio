CREATE TABLE IF NOT EXISTS connector_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  connector_installation_id UUID NOT NULL UNIQUE REFERENCES organization_connector_installations(id) ON DELETE CASCADE,
  auth_type VARCHAR(16) NOT NULL CHECK (auth_type IN ('OAUTH2', 'API_TOKEN', 'API_KEY')),
  credential_version VARCHAR(16) NOT NULL DEFAULT 'v1',
  encryption_key_version VARCHAR(32) NOT NULL,
  encrypted_payload JSONB NOT NULL CHECK (jsonb_typeof(encrypted_payload) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  last_refreshed_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  provider_account_name VARCHAR(160),
  provider_account_email VARCHAR(320),
  granted_scopes TEXT[] NOT NULL DEFAULT '{}',
  connection_state VARCHAR(20) NOT NULL DEFAULT 'NOT_CONNECTED' CHECK (connection_state IN ('NOT_CONNECTED', 'CONNECTED', 'REAUTH_REQUIRED', 'ERROR', 'DISCONNECTED'))
);
CREATE INDEX IF NOT EXISTS idx_connector_credentials_org ON connector_credentials (organization_id);
CREATE INDEX IF NOT EXISTS idx_connector_credentials_org_revoked ON connector_credentials (organization_id, revoked_at);
ALTER TABLE connector_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_credentials FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS connector_credentials_tenant_isolation ON connector_credentials;
CREATE POLICY connector_credentials_tenant_isolation ON connector_credentials
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
