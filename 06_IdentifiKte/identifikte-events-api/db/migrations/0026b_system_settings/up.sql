-- 003_create_system_settings.sql

CREATE TABLE IF NOT EXISTS system_settings (
    key VARCHAR(100) PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Insert default rows so they exist and can be updated easily
INSERT INTO system_settings (key, value) VALUES 
('global_email', '{"enabled": false, "provider": "smtp", "credentials": {}, "from_email": ""}'::jsonb),
('global_billing', '{"enabled": false, "mercadopago_token": "", "marketplace_fee": 0}'::jsonb)
ON CONFLICT (key) DO NOTHING;
