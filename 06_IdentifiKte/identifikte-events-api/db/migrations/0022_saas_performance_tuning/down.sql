-- Migration 0022: Revert SaaS Performance Tuning

DROP INDEX IF EXISTS idx_organizations_custom_domain;
DROP INDEX IF EXISTS idx_organizations_slug;

DROP INDEX IF EXISTS idx_events_base_organization_id;
DROP INDEX IF EXISTS idx_registrations_base_org_id;

DROP INDEX IF EXISTS idx_audit_logs_org_created_at;
DROP INDEX IF EXISTS idx_email_logs_org_created_at;
DROP INDEX IF EXISTS idx_invoices_org_created_at;
DROP INDEX IF EXISTS idx_payments_org_created_at;

DROP INDEX IF EXISTS idx_staff_org_status_active;
