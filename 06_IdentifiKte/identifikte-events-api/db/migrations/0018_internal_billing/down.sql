DROP TABLE IF EXISTS subscription_history CASCADE;
DROP TABLE IF EXISTS payments CASCADE;

ALTER TABLE invoices
DROP COLUMN IF EXISTS description,
DROP COLUMN IF EXISTS billing_period_start,
DROP COLUMN IF EXISTS billing_period_end;
