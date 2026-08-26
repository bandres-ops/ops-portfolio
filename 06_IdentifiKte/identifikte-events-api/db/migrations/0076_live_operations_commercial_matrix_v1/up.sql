UPDATE plans
SET limits = limits || '{
  "allows_live_operations": true,
  "allows_vehicle_tracking": false
}'::jsonb,
updated_at = NOW()
WHERE plan_code = 'pro' OR LOWER(name) IN ('pro', 'professional', 'legacy pro');

UPDATE plans
SET limits = limits || '{
  "allows_live_operations": true,
  "allows_vehicle_tracking": true
}'::jsonb,
updated_at = NOW()
WHERE plan_code = 'enterprise' OR LOWER(name) = 'enterprise';

UPDATE plans
SET limits = limits || '{
  "allows_live_operations": false,
  "allows_vehicle_tracking": false
}'::jsonb,
updated_at = NOW()
WHERE plan_code = 'standard' OR LOWER(name) IN ('standard', 'starter');
