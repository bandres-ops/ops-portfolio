-- Commercial plan limits are stored in plans.limits so DB is the source of truth.
-- This migration only changes plan configuration. Existing events, registrations,
-- organizations and staff are intentionally preserved.
BEGIN;

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS plan_overrides JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Starter evolves into Standard without changing plan IDs or foreign keys.
UPDATE plans
SET name = 'Standard', plan_code = 'standard'
WHERE name = 'Starter'
  AND NOT EXISTS (SELECT 1 FROM plans existing_standard WHERE existing_standard.name = 'Standard');

-- Business remains available only for existing legacy organizations.
UPDATE plans SET is_legacy = TRUE WHERE name = 'Business' OR plan_code = 'business';

UPDATE plans
SET price = 0, monthly_price = 0, annual_price = 0, event_price = NULL,
    billing_mode = 'transactional', allows_free_events = FALSE,
    limits = limits || '{
      "events": -1, "paid_events": -1, "max_attendees_per_event": 1000,
      "attendees": 1000, "qrs": 1000, "staff": 5, "marketplace_fee_percent": 8,
      "allows_free_events": false, "allows_advanced_forms": false,
      "allows_file_uploads": false, "allows_live_map": false,
      "allows_operational_tools": false, "allows_advanced_branding": false,
      "allows_advanced_analytics": false, "allows_advanced_exports": false,
      "allows_forms": true, "allows_basic_forms": true, "allows_basic_reports": true,
      "allows_basic_exports": true, "allows_basic_branding": true,
      "allows_ticket_sales": true, "allows_qr": true, "allows_scanner": true,
      "allows_mercadopago": true, "allows_transactional_emails": true,
      "allows_basic_coupons": true, "allows_basic_staff": true,
      "allows_vehicle_tracking": false, "allows_live_operations": false,
      "allows_automations": false, "allows_white_label": false,
      "allows_custom_integrations": false
    }'::jsonb
WHERE plan_code = 'standard' OR name IN ('Starter', 'Standard');

UPDATE plans
SET allows_free_events = TRUE,
    limits = limits || '{
      "events": -1, "paid_events": -1, "max_attendees_per_event": 10000,
      "attendees": 10000, "qrs": 10000, "staff": 20, "marketplace_fee_percent": 5,
      "allows_free_events": true, "allows_advanced_forms": true,
      "allows_file_uploads": true, "allows_live_map": true,
      "allows_operational_tools": true, "allows_advanced_branding": true,
      "allows_advanced_analytics": true, "allows_advanced_exports": true,
      "allows_forms": true, "allows_basic_forms": true, "allows_basic_reports": true,
      "allows_basic_exports": true, "allows_basic_branding": true,
      "allows_ticket_sales": true, "allows_qr": true, "allows_scanner": true,
      "allows_mercadopago": true, "allows_transactional_emails": true,
      "allows_basic_coupons": true, "allows_basic_staff": true,
      "allows_vehicle_tracking": true, "allows_live_operations": true,
      "allows_automations": true, "allows_white_label": false,
      "allows_custom_integrations": false
    }'::jsonb
WHERE plan_code = 'pro' OR name = 'Pro';

-- Enterprise is custom. -1 is an internal sentinel only; the UI must describe
-- capacity and limits as negotiated/custom rather than as unlimited.
UPDATE plans
SET billing_mode = 'custom', monthly_price = NULL, annual_price = NULL, event_price = NULL,
    allows_free_events = TRUE,
    limits = limits || '{
      "events": -1, "paid_events": -1, "max_attendees_per_event": -1,
      "attendees": -1, "staff": -1, "marketplace_fee_percent": null,
      "allows_free_events": true, "allows_advanced_forms": true,
      "allows_file_uploads": true, "allows_live_map": true,
      "allows_operational_tools": true, "allows_advanced_branding": true,
      "allows_advanced_analytics": true, "allows_advanced_exports": true,
      "allows_forms": true, "allows_basic_forms": true, "allows_basic_reports": true,
      "allows_basic_exports": true, "allows_basic_branding": true,
      "allows_ticket_sales": true, "allows_qr": true, "allows_scanner": true,
      "allows_mercadopago": true, "allows_transactional_emails": true,
      "allows_basic_coupons": true, "allows_basic_staff": true,
      "allows_vehicle_tracking": true, "allows_live_operations": true,
      "allows_automations": true, "allows_white_label": true,
      "allows_custom_integrations": true,
      "custom_limits": true, "white_label": true, "integrations": true,
      "custom_support": true, "custom_sla": true
    }'::jsonb
WHERE plan_code = 'enterprise' OR name = 'Enterprise';

COMMIT;
