ALTER TABLE post_event_report_workflows DROP COLUMN IF EXISTS delivery_id;
DROP TABLE IF EXISTS post_event_report_delivery_attempts;
DROP TABLE IF EXISTS post_event_report_delivery_recipients;
DROP TABLE IF EXISTS post_event_report_deliveries;
DROP FUNCTION IF EXISTS touch_post_event_report_delivery_updated_at();
