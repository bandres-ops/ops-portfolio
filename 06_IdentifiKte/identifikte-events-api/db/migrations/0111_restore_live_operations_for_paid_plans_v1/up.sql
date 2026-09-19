-- Pro and Enterprise include live operations. Remove only the stale explicit
-- organization-level denial left by plan migrations that predated this matrix.
-- Other organization overrides remain intact.
UPDATE organizations AS organization
SET plan_overrides = organization.plan_overrides - 'allows_live_operations',
    updated_at = NOW()
WHERE organization.plan_overrides ->> 'allows_live_operations' = 'false'
  AND (
    EXISTS (
      SELECT 1
      FROM plans AS plan
      WHERE plan.id = organization.active_plan_id
        AND (plan.plan_code IN ('pro', 'professional', 'legacy_pro', 'enterprise')
          OR LOWER(plan.name) IN ('pro', 'professional', 'legacy pro', 'enterprise'))
    )
    OR EXISTS (
      SELECT 1
      FROM subscriptions AS subscription
      JOIN plans AS plan ON plan.id = subscription.plan_id
      WHERE subscription.organization_id = organization.id
        AND subscription.status = 'active'
        AND (plan.plan_code IN ('pro', 'professional', 'legacy_pro', 'enterprise')
          OR LOWER(plan.name) IN ('pro', 'professional', 'legacy pro', 'enterprise'))
    )
  );
