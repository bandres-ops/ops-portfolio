-- Drop the existing constraint
ALTER TABLE registrations_base 
  DROP CONSTRAINT IF EXISTS registrations_payment_status_check;

-- Add the updated constraint with all valid terminal states
ALTER TABLE registrations_base 
  ADD CONSTRAINT registrations_payment_status_check 
  CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded', 'charged_back', 'cancelled'));
