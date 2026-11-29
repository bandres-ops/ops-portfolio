ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS contract_terms JSONB;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS provider_cancelled_at TIMESTAMPTZ;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS plan_change JSONB;
-- Historical contracts remain NULL: do not invent terms from today's catalogue.
