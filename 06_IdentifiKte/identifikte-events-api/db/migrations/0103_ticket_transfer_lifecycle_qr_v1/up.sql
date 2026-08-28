ALTER TABLE registrations_base
  ADD COLUMN IF NOT EXISTS qr_generation INTEGER NOT NULL DEFAULT 1;

ALTER TABLE registrations_base
  ADD CONSTRAINT registrations_qr_generation_positive CHECK (qr_generation > 0);

ALTER TABLE ticket_transfers ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
UPDATE ticket_transfers SET expires_at = created_at + INTERVAL '48 hours' WHERE expires_at IS NULL;
ALTER TABLE ticket_transfers
  ALTER COLUMN expires_at SET DEFAULT (NOW() + INTERVAL '48 hours'),
  ALTER COLUMN expires_at SET NOT NULL;

ALTER TABLE ticket_transfers
  ADD COLUMN IF NOT EXISTS organization_id UUID,
  ADD COLUMN IF NOT EXISTS event_id UUID;
UPDATE ticket_transfers t
SET organization_id = e.organization_id, event_id = r.event_id
FROM registrations_base r JOIN events e ON e.id = r.event_id
WHERE r.id = t.ticket_id AND (t.organization_id IS NULL OR t.event_id IS NULL);
ALTER TABLE ticket_transfers ALTER COLUMN organization_id SET NOT NULL, ALTER COLUMN event_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ticket_transfers_ticket_status_expiry
  ON ticket_transfers (ticket_id, status, expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_ticket_transfers_one_pending_ticket
  ON ticket_transfers (ticket_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_ticket_transfers_org_event ON ticket_transfers (organization_id, event_id);

ALTER TABLE ticket_transfers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ticket_transfers_tenant_isolation ON ticket_transfers;
CREATE POLICY ticket_transfers_tenant_isolation ON ticket_transfers
  USING (current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid)
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1'
    OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);
