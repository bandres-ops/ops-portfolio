UPDATE plans
SET limits = jsonb_set(COALESCE(limits, '{}'::jsonb), '{allows_custom_email_sender}', 'true'::jsonb, true)
WHERE plan_code = 'enterprise' OR LOWER(name) = 'enterprise';

UPDATE plans
SET limits = jsonb_set(COALESCE(limits, '{}'::jsonb), '{allows_custom_email_sender}', 'false'::jsonb, true)
WHERE NOT (plan_code = 'enterprise' OR LOWER(name) = 'enterprise');
