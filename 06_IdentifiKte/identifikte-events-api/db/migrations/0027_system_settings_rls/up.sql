ALTER TABLE system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_settings FORCE ROW LEVEL SECURITY;

CREATE POLICY superadmin_only_system_settings ON system_settings
FOR ALL
USING (current_setting('app.is_superadmin', true) = '1');
