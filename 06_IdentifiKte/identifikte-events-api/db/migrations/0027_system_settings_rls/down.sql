DROP POLICY IF EXISTS superadmin_only_system_settings ON system_settings;
ALTER TABLE system_settings DISABLE ROW LEVEL SECURITY;
