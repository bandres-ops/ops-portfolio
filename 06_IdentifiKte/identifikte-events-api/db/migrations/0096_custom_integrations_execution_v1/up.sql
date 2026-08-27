CREATE TABLE IF NOT EXISTS connector_executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  connector_installation_id UUID NOT NULL REFERENCES organization_connector_installations(id) ON DELETE CASCADE,
  connector_key VARCHAR(64) NOT NULL,
  connector_version VARCHAR(32) NOT NULL,
  operation VARCHAR(100) NOT NULL,
  source_type VARCHAR(32) NOT NULL DEFAULT 'manual',
  source_id VARCHAR(160) NOT NULL DEFAULT 'none',
  source_event_id UUID,
  input_payload JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(input_payload) = 'object'),
  idempotency_key VARCHAR(500) NOT NULL UNIQUE,
  status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','RUNNING','SUCCEEDED','RETRYING','FAILED','DEAD','CANCELLED')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 6 CHECK (max_attempts BETWEEN 1 AND 10),
  scheduled_for TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  next_retry_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_error_code VARCHAR(64),
  last_error_summary VARCHAR(240),
  correlation_id VARCHAR(128),
  causation_id VARCHAR(128),
  result_metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(result_metadata) = 'object')
);
CREATE INDEX IF NOT EXISTS idx_connector_executions_claim ON connector_executions (status, scheduled_for, updated_at);
CREATE INDEX IF NOT EXISTS idx_connector_executions_installation ON connector_executions (organization_id, connector_installation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_connector_executions_org ON connector_executions (organization_id, created_at DESC);
ALTER TABLE connector_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_executions FORCE ROW LEVEL SECURITY;
CREATE POLICY connector_executions_tenant_isolation ON connector_executions USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1') WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

CREATE TABLE IF NOT EXISTS connector_execution_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  execution_id UUID NOT NULL REFERENCES connector_executions(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  outcome VARCHAR(24) NOT NULL CHECK (outcome IN ('RUNNING','SUCCEEDED','RETRYING','FAILED','DEAD','CANCELLED')),
  http_status INTEGER,
  provider_error_code VARCHAR(64),
  safe_error_summary VARCHAR(240),
  retry_after_at TIMESTAMPTZ,
  duration_ms NUMERIC,
  safe_response_metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(safe_response_metadata) = 'object'),
  UNIQUE (execution_id, attempt_number)
);
CREATE INDEX IF NOT EXISTS idx_connector_attempts_org_execution ON connector_execution_attempts (organization_id, execution_id, attempt_number);
ALTER TABLE connector_execution_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_execution_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY connector_execution_attempts_tenant_isolation ON connector_execution_attempts USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1') WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');

CREATE TABLE IF NOT EXISTS connector_sync_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  connector_installation_id UUID NOT NULL REFERENCES organization_connector_installations(id) ON DELETE CASCADE,
  sync_key VARCHAR(160) NOT NULL,
  cursor JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(cursor) = 'object'),
  last_success_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (connector_installation_id, sync_key)
);
CREATE INDEX IF NOT EXISTS idx_connector_sync_state_org ON connector_sync_state (organization_id, connector_installation_id);
ALTER TABLE connector_sync_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_sync_state FORCE ROW LEVEL SECURITY;
CREATE POLICY connector_sync_state_tenant_isolation ON connector_sync_state USING (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1') WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid OR current_setting('app.is_superadmin', TRUE) = '1');
