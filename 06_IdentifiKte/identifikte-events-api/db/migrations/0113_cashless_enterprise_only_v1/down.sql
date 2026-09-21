UPDATE plans
SET limits = COALESCE(limits, '{}'::jsonb) - 'allows_cashless';
