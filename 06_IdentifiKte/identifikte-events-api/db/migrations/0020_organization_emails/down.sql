DROP POLICY IF EXISTS tenant_isolation_email_logs ON email_logs;
DROP TABLE IF EXISTS email_logs;

ALTER TABLE organizations 
DROP COLUMN IF EXISTS email_settings;
