-- Create event_entitlements table
CREATE TABLE IF NOT EXISTS event_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  plan_code VARCHAR(50) NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'active',
  source VARCHAR(100),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE(event_id, plan_code)
);

CREATE INDEX IF NOT EXISTS idx_event_entitlements_event_id ON event_entitlements(event_id);
CREATE INDEX IF NOT EXISTS idx_event_entitlements_org_id ON event_entitlements(organization_id);

-- Alter plans table to support new commercial model
ALTER TABLE plans
  ADD COLUMN IF NOT EXISTS plan_code VARCHAR(50),
  ADD COLUMN IF NOT EXISTS billing_mode VARCHAR(50) DEFAULT 'subscription',
  ADD COLUMN IF NOT EXISTS monthly_price DECIMAL(10, 2),
  ADD COLUMN IF NOT EXISTS annual_price DECIMAL(10, 2),
  ADD COLUMN IF NOT EXISTS event_price DECIMAL(10, 2),
  ADD COLUMN IF NOT EXISTS allows_free_events BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_legacy BOOLEAN DEFAULT FALSE;

-- Migrate existing data safely
-- We assume the existing seed plans: Starter, Pro, Business, Enterprise

-- 1. Standard (former Starter)
UPDATE plans
SET 
  name = 'Standard',
  plan_code = 'standard',
  billing_mode = 'transactional',
  monthly_price = 0,
  annual_price = 0,
  event_price = 0,
  allows_free_events = FALSE,
  is_legacy = FALSE,
  limits = jsonb_set(jsonb_set(limits, '{marketplace_fee_percent}', '8'::jsonb), '{events}', '-1'::jsonb) -- Unlimited events now for standard
WHERE name = 'Starter' OR name = 'Standard';

-- 2. Pro
UPDATE plans
SET 
  plan_code = 'pro',
  billing_mode = 'subscription',
  monthly_price = NULL, -- To be defined commercially
  annual_price = NULL,
  event_price = NULL, -- Support for event entitlement purchases
  allows_free_events = TRUE,
  is_legacy = FALSE,
  limits = jsonb_set(limits, '{marketplace_fee_percent}', '5'::jsonb)
WHERE name = 'Pro';

-- 3. Business (Legacy)
UPDATE plans
SET 
  plan_code = 'business',
  billing_mode = 'subscription',
  monthly_price = price, -- Retain old price for display if needed
  allows_free_events = TRUE,
  is_legacy = TRUE
WHERE name = 'Business';

-- 4. Enterprise
UPDATE plans
SET 
  plan_code = 'enterprise',
  billing_mode = 'custom',
  monthly_price = NULL,
  annual_price = NULL,
  event_price = NULL,
  allows_free_events = TRUE,
  is_legacy = FALSE
WHERE name = 'Enterprise';

-- Set plan_code for any unknown custom plans (fallback)
UPDATE plans SET plan_code = 'custom', is_legacy = TRUE WHERE plan_code IS NULL;

ALTER TABLE plans ALTER COLUMN plan_code SET NOT NULL;
ALTER TABLE plans ALTER COLUMN billing_mode SET NOT NULL;
