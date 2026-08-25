-- Add independent entitlement keys without changing historical event, payment,
-- registration or QR data. Legacy operational keys remain as fallbacks in the
-- resolver for plans that have not yet received these values.
UPDATE plans
SET limits = limits || jsonb_build_object(
  'allows_gps_tracking', COALESCE(
    CASE WHEN limits ? 'allows_gps_tracking' THEN (limits->>'allows_gps_tracking')::boolean END,
    CASE WHEN limits ? 'allows_live_map' THEN (limits->>'allows_live_map')::boolean ELSE false END
  ),
  'allows_operation_groups', COALESCE(
    CASE WHEN limits ? 'allows_operation_groups' THEN (limits->>'allows_operation_groups')::boolean END,
    CASE WHEN limits ? 'allows_operational_tools' THEN (limits->>'allows_operational_tools')::boolean ELSE false END
  ),
  'allows_checkpoints', COALESCE(
    CASE WHEN limits ? 'allows_checkpoints' THEN (limits->>'allows_checkpoints')::boolean END,
    CASE WHEN limits ? 'allows_operational_tools' THEN (limits->>'allows_operational_tools')::boolean ELSE false END
  ),
  'allows_live_operations', COALESCE(
    CASE WHEN limits ? 'allows_live_operations' THEN (limits->>'allows_live_operations')::boolean END,
    CASE WHEN limits ? 'allows_operational_tools' THEN (limits->>'allows_operational_tools')::boolean ELSE false END
  )
)
WHERE limits IS NOT NULL;
