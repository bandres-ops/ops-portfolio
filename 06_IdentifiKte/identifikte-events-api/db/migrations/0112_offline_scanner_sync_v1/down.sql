DROP INDEX IF EXISTS scans_event_client_scan_id_unique;
ALTER TABLE scans DROP COLUMN IF EXISTS client_scan_id;
