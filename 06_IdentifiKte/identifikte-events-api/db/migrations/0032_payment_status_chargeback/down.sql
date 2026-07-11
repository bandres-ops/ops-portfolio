-- Revert to the original constraint (removes charged_back and cancelled)
-- First update any rows to 'failed' to prevent check constraint violations
UPDATE registrations_base 
SET payment_status = 'failed' 
WHERE payment_status IN ('charged_back', 'cancelled');

ALTER TABLE registrations_base 
  DROP CONSTRAINT IF EXISTS registrations_payment_status_check;

ALTER TABLE registrations_base 
  ADD CONSTRAINT registrations_payment_status_check 
  CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded'));
