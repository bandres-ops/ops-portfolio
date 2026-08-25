ALTER TABLE IF EXISTS export_jobs NO FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_export_jobs ON export_jobs;

ALTER TABLE IF EXISTS financial_ledger_entries NO FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS financial_ledger_tenant_isolation ON financial_ledger_entries;
