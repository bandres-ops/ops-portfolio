ALTER TABLE invoices
ADD COLUMN IF NOT EXISTS description VARCHAR(255),
ADD COLUMN IF NOT EXISTS billing_period_start TIMESTAMP,
ADD COLUMN IF NOT EXISTS billing_period_end TIMESTAMP;

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
  amount DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'USD',
  provider VARCHAR(50) NOT NULL, -- e.g., 'mercadopago', 'stripe', 'manual'
  provider_payment_id VARCHAR(255),
  status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending', 'success', 'failed', 'refunded'
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_organization_id ON payments(organization_id);
CREATE INDEX IF NOT EXISTS idx_payments_invoice_id ON payments(invoice_id);

CREATE TABLE IF NOT EXISTS subscription_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  previous_plan_id UUID REFERENCES plans(id) ON DELETE SET NULL,
  new_plan_id UUID REFERENCES plans(id) ON DELETE SET NULL,
  change_type VARCHAR(50) NOT NULL, -- 'upgrade', 'downgrade', 'cancellation', 'renewal'
  prorated_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscription_history_org_id ON subscription_history(organization_id);

-- Enable RLS
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_history ENABLE ROW LEVEL SECURITY;

-- Policies for payments
CREATE POLICY tenant_isolation_payments ON payments USING (
  current_setting('app.is_superadmin', TRUE) = '1'
  OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
);

-- Policies for subscription_history
CREATE POLICY tenant_isolation_subscription_history ON subscription_history USING (
  current_setting('app.is_superadmin', TRUE) = '1'
  OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid
);
