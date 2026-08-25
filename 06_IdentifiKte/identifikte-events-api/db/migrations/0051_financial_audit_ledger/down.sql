DROP TRIGGER IF EXISTS financial_ledger_append_only ON financial_ledger_entries;
DROP FUNCTION IF EXISTS prevent_financial_ledger_mutation();
DROP POLICY IF EXISTS financial_ledger_tenant_isolation ON financial_ledger_entries;
DROP TABLE IF EXISTS financial_ledger_entries;
