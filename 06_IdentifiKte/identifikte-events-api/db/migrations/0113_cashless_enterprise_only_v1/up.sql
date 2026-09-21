-- Cashless is an Enterprise capability. It is intentionally independent from
-- live operations, which continues to be available to Pro and Enterprise.
UPDATE plans
SET limits = jsonb_set(
  COALESCE(limits, '{}'::jsonb),
  '{allows_cashless}',
  CASE
    WHEN plan_code = 'enterprise' OR LOWER(name) = 'enterprise' THEN 'true'::jsonb
    ELSE 'false'::jsonb
  END,
  true
);

-- Remove legacy organization-level grants so the plan catalog remains the
-- source of truth for this Enterprise-only capability.
UPDATE organizations
SET plan_overrides = COALESCE(plan_overrides, '{}'::jsonb) - 'allows_cashless',
    updated_at = NOW()
WHERE plan_overrides ? 'allows_cashless';
