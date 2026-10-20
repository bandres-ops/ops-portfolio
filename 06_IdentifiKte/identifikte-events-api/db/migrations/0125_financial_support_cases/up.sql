CREATE TABLE IF NOT EXISTS financial_support_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  event_id UUID REFERENCES events_base(id) ON DELETE SET NULL,
  registration_id UUID REFERENCES registrations_base(id) ON DELETE SET NULL,
  category VARCHAR(40) NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'open',
  priority VARCHAR(16) NOT NULL DEFAULT 'normal',
  assigned_to UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT financial_support_case_category_check CHECK (category IN ('payment_missing','ticket_missing','funds_unavailable','amount_mismatch','refund','duplicate_charge','other')),
  CONSTRAINT financial_support_case_status_check CHECK (status IN ('open','in_review','waiting_reply','referred_provider','resolved','closed')),
  CONSTRAINT financial_support_case_priority_check CHECK (priority IN ('low','normal','high','urgent')),
  CONSTRAINT financial_support_case_description_length CHECK (length(trim(description)) BETWEEN 5 AND 4000)
);

CREATE TABLE IF NOT EXISTS financial_support_case_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES financial_support_cases(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  author_id UUID REFERENCES users(id) ON DELETE SET NULL,
  author_role VARCHAR(24) NOT NULL DEFAULT 'organization',
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT financial_support_message_length CHECK (length(trim(message)) BETWEEN 1 AND 4000)
);

CREATE INDEX IF NOT EXISTS idx_financial_support_cases_org_updated
  ON financial_support_cases (organization_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_financial_support_cases_status_updated
  ON financial_support_cases (status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_financial_support_messages_case_time
  ON financial_support_case_messages (case_id, created_at ASC);

ALTER TABLE financial_support_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_support_case_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY financial_support_cases_tenant_isolation ON financial_support_cases
  USING (current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid)
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);

CREATE POLICY financial_support_messages_tenant_isolation ON financial_support_case_messages
  USING (current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid)
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);
