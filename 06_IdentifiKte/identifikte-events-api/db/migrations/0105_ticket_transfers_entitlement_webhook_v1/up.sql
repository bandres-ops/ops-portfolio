-- Ticket Transfers is a core ticket-access capability. Keep the decision in
-- the canonical plan limits JSON used by featureEntitlementService.
UPDATE plans
SET limits = jsonb_set(COALESCE(limits, '{}'::jsonb), '{allows_ticket_transfers}', 'true'::jsonb, true),
    updated_at = NOW()
WHERE plan_code IN ('standard', 'pro', 'enterprise')
   OR LOWER(name) IN ('standard', 'starter', 'pro', 'professional', 'legacy pro', 'enterprise');

-- A null marker means that a historical transfer fact predates webhook
-- activation. New transfer facts set this marker at insertion time, so the
-- reconciler cannot backfill old accepted transfers after deployment.
ALTER TABLE operational_events
  ADD COLUMN IF NOT EXISTS outbound_webhook_eligible_at TIMESTAMPTZ;
