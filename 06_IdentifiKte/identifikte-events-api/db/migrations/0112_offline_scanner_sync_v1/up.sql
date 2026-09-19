ALTER TABLE scans
  ADD COLUMN IF NOT EXISTS client_scan_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS scans_event_client_scan_id_unique
  ON scans (event_id, client_scan_id)
  WHERE client_scan_id IS NOT NULL;
