-- Revert the constraint to the previous version (without 'password_reset')
ALTER TABLE auth_refresh_sessions
  DROP CONSTRAINT IF EXISTS auth_refresh_sessions_reason_check;

ALTER TABLE auth_refresh_sessions
  ADD CONSTRAINT auth_refresh_sessions_reason_check CHECK (
    revoked_reason IS NULL
    OR revoked_reason IN (
      'logout',
      'rotated',
      'reuse_detected',
      'expired',
      'manual_revocation'
    )
  );
