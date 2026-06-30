-- Drop the new constraint
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;

-- Add the old constraint back
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('superadmin', 'admin', 'staff'));
