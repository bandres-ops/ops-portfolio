-- Enforce the policies for the table owner as well. The application must set
-- app.current_org_id/app.is_superadmin inside every transaction.
ALTER TABLE organizations FORCE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;
ALTER TABLE events_base FORCE ROW LEVEL SECURITY;
ALTER TABLE registrations_base FORCE ROW LEVEL SECURITY;
ALTER TABLE staff FORCE ROW LEVEL SECURITY;
ALTER TABLE staff_locations FORCE ROW LEVEL SECURITY;
ALTER TABLE scans FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE auth_refresh_sessions FORCE ROW LEVEL SECURITY;
ALTER TABLE password_reset_tokens FORCE ROW LEVEL SECURITY;
ALTER TABLE email_jobs FORCE ROW LEVEL SECURITY;
ALTER TABLE staff_geofence_status FORCE ROW LEVEL SECURITY;
ALTER TABLE plans FORCE ROW LEVEL SECURITY;
ALTER TABLE subscriptions FORCE ROW LEVEL SECURITY;
ALTER TABLE invoices FORCE ROW LEVEL SECURITY;
ALTER TABLE billing_details FORCE ROW LEVEL SECURITY;
ALTER TABLE usage FORCE ROW LEVEL SECURITY;
ALTER TABLE payments FORCE ROW LEVEL SECURITY;
ALTER TABLE subscription_history FORCE ROW LEVEL SECURITY;
ALTER TABLE email_logs FORCE ROW LEVEL SECURITY;

-- Public domain resolution is constrained to the requested host. It does not
-- expose a general organization listing to unauthenticated requests.
CREATE POLICY public_domain_lookup_organizations ON organizations FOR SELECT
  USING (
    NULLIF(current_setting('app.public_domain', TRUE), '') IS NOT NULL
    AND (
      custom_domain = current_setting('app.public_domain', TRUE)
      OR slug = current_setting('app.public_domain', TRUE)
    )
  );
