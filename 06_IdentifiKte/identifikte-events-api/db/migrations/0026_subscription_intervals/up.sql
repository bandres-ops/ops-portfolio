-- Add interval columns to plans
ALTER TABLE plans ADD COLUMN IF NOT EXISTS interval_count INTEGER NOT NULL DEFAULT 1;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS interval_type VARCHAR(20) NOT NULL DEFAULT 'months';

-- Update Enterprise to be quarterly
UPDATE plans SET interval_count = 3 WHERE name = 'Enterprise';
