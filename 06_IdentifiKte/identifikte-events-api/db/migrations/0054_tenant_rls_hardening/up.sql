-- Harden tenant-owned tables created after the original multi-tenant migration.
-- No data is changed by this migration.

ALTER TABLE IF EXISTS export_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS export_jobs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_export_jobs ON export_jobs;
CREATE POLICY tenant_isolation_export_jobs ON export_jobs
  USING (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );

ALTER TABLE IF EXISTS financial_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS financial_ledger_entries FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS financial_ledger_tenant_isolation ON financial_ledger_entries;
CREATE POLICY financial_ledger_tenant_isolation ON financial_ledger_entries
  USING (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
  );
