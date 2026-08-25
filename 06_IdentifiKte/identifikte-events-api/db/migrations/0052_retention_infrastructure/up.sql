-- Retention infrastructure only. This migration does not modify existing data.
CREATE TABLE IF NOT EXISTS retention_legal_holds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_type VARCHAR(32) NOT NULL,
  scope_key TEXT NOT NULL,
  resource_type VARCHAR(64),
  reason TEXT NOT NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  released_at TIMESTAMPTZ,
  CONSTRAINT retention_legal_hold_scope_check CHECK (
    scope_type IN ('organization', 'event', 'registration', 'attendee', 'payment', 'resource')
  )
);

CREATE INDEX IF NOT EXISTS idx_retention_legal_holds_active_scope
  ON retention_legal_holds (scope_type, scope_key)
  WHERE released_at IS NULL;

CREATE TABLE IF NOT EXISTS retention_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name VARCHAR(64) NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  dry_run BOOLEAN NOT NULL DEFAULT TRUE,
  status VARCHAR(16) NOT NULL DEFAULT 'running',
  candidates INTEGER NOT NULL DEFAULT 0,
  processed INTEGER NOT NULL DEFAULT 0,
  skipped_legal_hold INTEGER NOT NULL DEFAULT 0,
  errors INTEGER NOT NULL DEFAULT 0,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT retention_run_status_check CHECK (
    status IN ('running', 'completed', 'failed')
  )
);

CREATE INDEX IF NOT EXISTS idx_retention_runs_job_started
  ON retention_runs (job_name, started_at DESC);
