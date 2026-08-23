ALTER TABLE users
ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS pending_email VARCHAR(255),
ADD COLUMN IF NOT EXISTS email_verification_token_hash VARCHAR(255),
ADD COLUMN IF NOT EXISTS email_verification_expires_at TIMESTAMP;

-- Para no bloquear a los usuarios existentes que ya demostraron propiedad o fueron creados por el sistema,
-- marcamos su correo como verificado (excepto si están suspendidos o pendientes por alguna otra razón, 
-- pero para estar seguros lo hacemos a todos los que ya existen).
UPDATE users 
SET email_verified_at = NOW() 
WHERE email_verified_at IS NULL;
