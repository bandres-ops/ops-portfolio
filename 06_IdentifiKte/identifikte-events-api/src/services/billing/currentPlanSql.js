// The organization plan is a cache, not proof of an ongoing subscription.
// Keep transactional plans and manually assigned custom contracts; recurring
// plans require a current paid period. Event purchases are resolved separately.
const currentOrganizationPlanJoins = `
    JOIN plans assigned_plan ON o.active_plan_id = assigned_plan.id
    LEFT JOIN LATERAL (
      SELECT s.* FROM subscriptions s
      WHERE s.organization_id = o.id AND s.status = 'active'
        AND s.current_period_start <= NOW()
        AND s.current_period_end > NOW()
      ORDER BY s.created_at DESC, s.id DESC LIMIT 1
    ) sub ON TRUE
    JOIN plans base_plan ON base_plan.id = CASE
      WHEN (assigned_plan.billing_mode = 'subscription'
        OR EXISTS (SELECT 1 FROM subscriptions history
          WHERE history.organization_id = o.id AND history.plan_id = assigned_plan.id))
        AND assigned_plan.billing_mode <> 'transactional'
      THEN COALESCE(sub.plan_id, (
        SELECT fallback.id FROM plans fallback
        WHERE fallback.plan_code = 'standard'
          AND fallback.billing_mode = 'transactional'
          AND COALESCE(fallback.is_legacy, FALSE) = FALSE
        ORDER BY fallback.id LIMIT 1
      ))
      ELSE assigned_plan.id
    END`;

module.exports = { currentOrganizationPlanJoins };
