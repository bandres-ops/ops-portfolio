BEGIN;

UPDATE plans
SET price = 0, monthly_price = 0, annual_price = 0, event_price = 0,
    billing_mode = 'transactional', allows_free_events = FALSE,
    limits = limits || '{"events": -1, "attendees": 150, "staff": 2, "qrs": 150, "marketplace_fee_percent": 8}'::jsonb
WHERE plan_code = 'standard' OR name IN ('Starter', 'Standard');

UPDATE plans
SET limits = limits || '{"events": 3, "attendees": 600, "staff": 7, "qrs": 600, "marketplace_fee_percent": 5}'::jsonb
WHERE plan_code = 'pro' OR name = 'Pro';

COMMIT;
