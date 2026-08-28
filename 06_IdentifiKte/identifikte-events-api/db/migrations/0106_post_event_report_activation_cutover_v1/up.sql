CREATE TABLE IF NOT EXISTS system_feature_activation (
  feature_key VARCHAR(120) PRIMARY KEY,
  activated_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO system_feature_activation (feature_key, activated_at)
VALUES ('POST_EVENT_REPORT_AUTO_WORKFLOW', CURRENT_TIMESTAMP)
ON CONFLICT (feature_key) DO NOTHING;

CREATE INDEX IF NOT EXISTS system_feature_activation_activated_at
  ON system_feature_activation (activated_at);
