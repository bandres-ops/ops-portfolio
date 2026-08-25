-- Canonical customer-facing catalog: Standard, Pro and Enterprise.
-- Legacy plans and the organizations that still use them are preserved.
BEGIN;

CREATE TABLE IF NOT EXISTS legacy_plan_organization_snapshot (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES plans(id) ON DELETE SET NULL,
  plan_code VARCHAR(50),
  plan_name VARCHAR(100),
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, plan_id)
);

INSERT INTO legacy_plan_organization_snapshot (organization_id, plan_id, plan_code, plan_name)
SELECT o.id, p.id, p.plan_code, p.name
FROM organizations o
JOIN plans p ON p.id = o.active_plan_id
WHERE p.plan_code IN ('starter', 'business')
   OR LOWER(p.name) IN ('starter', 'business')
ON CONFLICT (organization_id, plan_id) DO NOTHING;

-- Starter/Business remain queryable for historical compatibility but are not
-- customer-facing plans for new organizations.
UPDATE plans
SET is_legacy = TRUE, updated_at = NOW()
WHERE plan_code IN ('starter', 'business') OR LOWER(name) IN ('starter', 'business');

INSERT INTO plans (name, plan_code, billing_mode, monthly_price, annual_price, price, allows_free_events, is_legacy, limits)
SELECT 'Standard', 'standard', 'transactional', 0, 0, 0, FALSE, FALSE, '{}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM plans WHERE plan_code = 'standard' OR LOWER(name) = 'standard');

INSERT INTO plans (name, plan_code, billing_mode, monthly_price, annual_price, price, allows_free_events, is_legacy, limits)
SELECT 'Pro', 'pro', 'subscription', NULL, NULL, 0, TRUE, FALSE, '{}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM plans WHERE plan_code = 'pro' OR LOWER(name) = 'pro');

INSERT INTO plans (name, plan_code, billing_mode, monthly_price, annual_price, price, allows_free_events, is_legacy, limits)
SELECT 'Enterprise', 'enterprise', 'custom', NULL, NULL, 0, TRUE, FALSE, '{}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM plans WHERE plan_code = 'enterprise' OR LOWER(name) = 'enterprise');

UPDATE plans
SET name = 'Standard', billing_mode = 'transactional', monthly_price = 0,
    annual_price = 0, allows_free_events = FALSE, is_legacy = FALSE,
    limits = limits || '{
      "events": -1, "paid_events": -1, "max_attendees_per_event": 1000,
      "marketplace_fee_percent": 8, "allows_free_events": false,
      "allows_forms": true, "allows_basic_forms": true,
      "allows_basic_reports": true, "allows_basic_exports": true,
      "allows_basic_branding": true, "allows_ticket_sales": true,
      "allows_qr": true, "allows_scanner": true,
      "allows_mercadopago": true, "allows_transactional_emails": true,
      "allows_basic_coupons": true, "allows_basic_staff": true,
      "allows_file_uploads": false, "allows_advanced_forms": false,
      "allows_live_map": false, "allows_operational_tools": false,
      "allows_advanced_branding": false, "allows_advanced_analytics": false,
      "allows_advanced_exports": false, "allows_vehicle_tracking": false,
      "allows_live_operations": false, "allows_automations": false,
      "allows_white_label": false, "allows_custom_integrations": false
    }'::jsonb,
    updated_at = NOW()
WHERE plan_code = 'standard' OR LOWER(name) = 'standard';

-- Pro monthly_price remains DB-controlled and may remain NULL until pricing is configured.
UPDATE plans
SET name = 'Pro', billing_mode = 'subscription', allows_free_events = TRUE,
    is_legacy = FALSE,
    limits = limits || '{
      "events": -1, "paid_events": -1, "max_attendees_per_event": 10000,
      "marketplace_fee_percent": 5, "allows_free_events": true,
      "allows_forms": true, "allows_basic_forms": true,
      "allows_basic_reports": true, "allows_basic_exports": true,
      "allows_basic_branding": true, "allows_ticket_sales": true,
      "allows_qr": true, "allows_scanner": true,
      "allows_mercadopago": true, "allows_transactional_emails": true,
      "allows_basic_coupons": true, "allows_basic_staff": true,
      "allows_file_uploads": true, "allows_advanced_forms": true,
      "allows_live_map": true, "allows_operational_tools": true,
      "allows_advanced_branding": true, "allows_advanced_analytics": true,
      "allows_advanced_exports": true, "allows_vehicle_tracking": true,
      "allows_live_operations": true, "allows_automations": true,
      "allows_white_label": false, "allows_custom_integrations": false
    }'::jsonb,
    updated_at = NOW()
WHERE plan_code = 'pro' OR LOWER(name) = 'pro';

-- Enterprise is custom: no universal attendee capacity or fee is promised.
UPDATE plans
SET name = 'Enterprise', billing_mode = 'custom', monthly_price = NULL,
    annual_price = NULL, event_price = NULL, allows_free_events = TRUE,
    is_legacy = FALSE,
    limits = limits || '{
      "events": -1, "paid_events": -1, "max_attendees_per_event": null,
      "marketplace_fee_percent": null, "allows_free_events": true,
      "allows_forms": true, "allows_file_uploads": true,
      "allows_advanced_forms": true, "allows_live_map": true,
      "allows_operational_tools": true, "allows_advanced_branding": true,
      "allows_advanced_analytics": true, "allows_advanced_exports": true,
      "allows_vehicle_tracking": true, "allows_live_operations": true,
      "allows_automations": true, "allows_white_label": true,
      "allows_custom_integrations": true, "custom_limits": true
    }'::jsonb,
    updated_at = NOW()
WHERE plan_code = 'enterprise' OR LOWER(name) = 'enterprise';

COMMIT;
