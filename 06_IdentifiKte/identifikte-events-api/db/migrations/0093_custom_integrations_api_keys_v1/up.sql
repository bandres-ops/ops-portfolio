CREATE TABLE IF NOT EXISTS organization_api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  prefix VARCHAR(64) NOT NULL UNIQUE,
  key_hash CHAR(64) NOT NULL UNIQUE,
  hash_version VARCHAR(32) NOT NULL DEFAULT 'v1_hmac_sha256',
  scopes TEXT[] NOT NULL CHECK (cardinality(scopes) > 0),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT organization_api_keys_expiry_check CHECK (expires_at IS NULL OR expires_at > created_at),
  CONSTRAINT organization_api_keys_revocation_check CHECK (revoked_at IS NULL OR revoked_at >= created_at)
);
CREATE INDEX IF NOT EXISTS idx_organization_api_keys_org_created ON organization_api_keys (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_organization_api_keys_org_active ON organization_api_keys (organization_id, revoked_at, expires_at);
ALTER TABLE organization_api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_api_keys FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS organization_api_keys_tenant_isolation ON organization_api_keys;
CREATE POLICY organization_api_keys_tenant_isolation ON organization_api_keys
  USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1')
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
