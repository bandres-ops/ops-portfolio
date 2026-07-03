CREATE TABLE IF NOT EXISTS plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  limits JSONB NOT NULL DEFAULT '{}'::jsonb,
  price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Seed basic plans
INSERT INTO plans (name, limits, price) VALUES
('Starter', '{"events": 1, "attendees": 100, "staff": 3, "storage_mb": 50, "emails": 500, "qrs": 100, "api_calls": 1000, "marketplace_fee_percent": 8}', 0.00),
('Pro', '{"events": 3, "attendees": 500, "staff": 10, "storage_mb": 500, "emails": 5000, "qrs": 500, "api_calls": 10000, "marketplace_fee_percent": 5}', 49.00),
('Business', '{"events": 10, "attendees": 2000, "staff": 30, "storage_mb": 2000, "emails": 20000, "qrs": 2000, "api_calls": 50000, "marketplace_fee_percent": 2}', 149.00),
('Enterprise', '{"events": -1, "attendees": -1, "staff": -1, "storage_mb": -1, "emails": -1, "qrs": -1, "api_calls": -1, "marketplace_fee_percent": 2}', 499.00)
ON CONFLICT (name) DO NOTHING;

-- Add active_plan_id to organizations
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS active_plan_id UUID REFERENCES plans(id) ON DELETE SET NULL;

-- Assign Starter plan to all organizations that don't have a plan
DO $$
DECLARE
  starter_plan_id UUID;
BEGIN
  SELECT id INTO starter_plan_id FROM plans WHERE name = 'Starter' LIMIT 1;
  UPDATE organizations SET active_plan_id = starter_plan_id WHERE active_plan_id IS NULL;
END $$;

ALTER TABLE organizations ALTER COLUMN active_plan_id SET NOT NULL;

CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES plans(id) ON DELETE RESTRICT,
  status VARCHAR(50) NOT NULL DEFAULT 'active',
  current_period_start TIMESTAMP NOT NULL DEFAULT NOW(),
  current_period_end TIMESTAMP NOT NULL DEFAULT (NOW() + INTERVAL '1 month'),
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_organization_id ON subscriptions(organization_id);

CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES subscriptions(id) ON DELETE SET NULL,
  amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  status VARCHAR(50) NOT NULL DEFAULT 'draft',
  invoice_url VARCHAR(500),
  paid_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invoices_organization_id ON invoices(organization_id);

CREATE TABLE IF NOT EXISTS billing_details (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  billing_email VARCHAR(255),
  payment_method_id VARCHAR(255),
  tax_id VARCHAR(100),
  address JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  period_start TIMESTAMP NOT NULL,
  period_end TIMESTAMP NOT NULL,
  events_count INT NOT NULL DEFAULT 0,
  attendees_count INT NOT NULL DEFAULT 0,
  staff_count INT NOT NULL DEFAULT 0,
  storage_used_mb DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  emails_sent INT NOT NULL DEFAULT 0,
  qrs_generated INT NOT NULL DEFAULT 0,
  api_calls INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_usage_organization_id ON usage(organization_id);
CREATE INDEX IF NOT EXISTS idx_usage_period ON usage(period_start, period_end);

-- Enable RLS
ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage ENABLE ROW LEVEL SECURITY;

-- Policies for plans (public read, superadmin write)
CREATE POLICY public_read_plans ON plans FOR SELECT USING (true);
CREATE POLICY superadmin_all_plans ON plans USING (current_setting('app.is_superadmin', TRUE) = '1');

-- Policies for subscriptions
CREATE POLICY tenant_isolation_subscriptions ON subscriptions USING (
  current_setting('app.is_superadmin', TRUE) = '1'
  OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
);

-- Policies for invoices
CREATE POLICY tenant_isolation_invoices ON invoices USING (
  current_setting('app.is_superadmin', TRUE) = '1'
  OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
);

-- Policies for billing_details
CREATE POLICY tenant_isolation_billing_details ON billing_details USING (
  current_setting('app.is_superadmin', TRUE) = '1'
  OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
);

-- Policies for usage
CREATE POLICY tenant_isolation_usage ON usage USING (
  current_setting('app.is_superadmin', TRUE) = '1'
  OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
);
