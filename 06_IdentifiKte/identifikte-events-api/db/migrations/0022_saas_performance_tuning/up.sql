-- Migration 0022: SaaS Performance Tuning
-- Creates missing B-Tree, UNIQUE and Composite indexes required for high-volume Multi-Tenant queries.

-- 1. UNIQUE Indexes for Tenant Resolution (domainTenantResolver.js)
-- Eliminates sequential scans during HTTP intercept, ensuring O(log N) lookup time for domain matching.
CREATE UNIQUE INDEX IF NOT EXISTS idx_organizations_custom_domain ON organizations(custom_domain);
CREATE UNIQUE INDEX IF NOT EXISTS idx_organizations_slug ON organizations(slug);

-- 2. Indexes for RLS and Limits (checkLimits.js)
-- Events and Registrations tables are heavily queried by organization_id for quota counting.
CREATE INDEX IF NOT EXISTS idx_events_base_organization_id ON events_base(organization_id);
CREATE INDEX IF NOT EXISTS idx_registrations_base_org_id ON registrations_base(organization_id);

-- 3. Composite Indexes for Dashboards (metricsController.js & saasBillingController.js)
-- These prevent in-memory sorts (Sort nodes in EXPLAIN ANALYZE) by combining filtering and sorting in the B-Tree.
CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created_at ON audit_logs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_logs_org_created_at ON email_logs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_org_created_at ON invoices(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_org_created_at ON payments(organization_id, created_at DESC);

-- 4. Partial / State Index for Active Staff Counting (checkLimits.js)
-- Optimized specifically for `SELECT COUNT(*) FROM staff WHERE organization_id = $1 AND status = 'active'`
CREATE INDEX IF NOT EXISTS idx_staff_org_status_active ON staff(organization_id) WHERE status = 'active';
